import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  Landmark,
  LineChart,
  PiggyBank,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type React from "react";
import { useState } from "react";
import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolioAssetType,
  FireSecurity,
} from "../types/fire";
import { generateId, maskAccountNumber } from "../utils/defaults";
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "../utils/fireDefaults";
import {
  computeSecurityHoldingValue,
  formatSecurityUnits,
  getEffectiveAccountActiveStatus,
  getOwnerDisplayName,
} from "../utils/firePortfolio";
import {
  ASSET_CLASS_ALLOCATION_PRESETS,
  type DraftAssetValuationEntry,
  formatInactiveAccountStatusLabel,
  parseNonNegUnits,
} from "../utils/portfolioAssetModalHelpers";
import { NumericInput } from "./NumericInput";
import { PersonBadge } from "./PersonBadge";

function renderAssetTypeIcon(type: FirePortfolioAssetType) {
  if (type === "cash_savings" || type === "term_deposit") {
    return (
      <PiggyBank className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
    );
  }
  return (
    <Landmark className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
  );
}

function AccountMetaSummary({
  account,
  people,
  acctType,
  statusLabel,
  showMaskedNumber,
}: {
  account: FireAccount;
  people: FirePerson[];
  acctType: FirePortfolioAssetType;
  statusLabel: string | null;
  showMaskedNumber?: boolean;
}) {
  const jointOwnerIds = account.ownerId ? undefined : account.jointOwnerIds;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
      <span>{account.institution}</span>
      <span aria-hidden="true">·</span>
      <PersonBadge
        personId={account.ownerId ?? null}
        people={people}
        jointOwnerIds={jointOwnerIds}
        iconClassName="w-2.5 h-2.5 shrink-0"
        className={
          showMaskedNumber
            ? "text-[10px] font-medium px-1.5 py-0.5 rounded"
            : "text-[10.5px] font-medium px-1.5 py-0.5 rounded"
        }
        showJointIcon
      >
        {getOwnerDisplayName(account.ownerId ?? null, people, jointOwnerIds)}
      </PersonBadge>
      <span aria-hidden="true">·</span>
      <span className="font-medium text-slate-600 dark:text-slate-300">
        {getPortfolioAssetTypeLabel(acctType)}
      </span>
      {showMaskedNumber && account.accountNumber && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
            {maskAccountNumber(account.accountNumber)}
          </span>
        </>
      )}
      {statusLabel && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {statusLabel}
          </span>
        </>
      )}
    </div>
  );
}

interface AccountPickerOptionRowProps {
  account: FireAccount;
  isSelected: boolean;
  people: FirePerson[];
  refDate: string;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  onSelect: (accountId: string) => void;
}

function AccountPickerOptionRow({
  account,
  isSelected,
  people,
  refDate,
  institutionActiveRanges,
  onSelect,
}: AccountPickerOptionRowProps) {
  const acctType = mapAccountToPortfolioAssetType(account);
  const statusLabel = formatInactiveAccountStatusLabel(
    account,
    refDate,
    institutionActiveRanges,
  );
  const isInactive = statusLabel !== null;
  const rowTone = isSelected
    ? "bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600"
    : "bg-white dark:bg-[#161D22] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#1B2329]";

  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={() => onSelect(account.id)}
      className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${rowTone} ${isInactive ? "opacity-75" : ""}`}
    >
      <div className="min-w-0 flex items-center gap-2">
        {renderAssetTypeIcon(acctType)}
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
            {account.name}
          </p>
          <AccountMetaSummary
            account={account}
            people={people}
            acctType={acctType}
            statusLabel={statusLabel}
            showMaskedNumber
          />
        </div>
      </div>
      {isSelected && (
        <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
      )}
    </button>
  );
}

interface AccountPickerSectionProps {
  accountPickerBtnId: string;
  accountPickerRef: React.RefObject<HTMLDivElement | null>;
  draftAccountFiFilter: string;
  draftAccountId: string;
  selectedDraftAccount: FireAccount | null;
  availableAccounts: FireAccount[];
  filteredAccounts: FireAccount[];
  accountInstitutions: Array<{ name: string; count: number }>;
  hiddenInactiveCount: number;
  showInactive: boolean;
  isOpen: boolean;
  people: FirePerson[];
  refDate: string;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  onToggleInactive: () => void;
  onFiFilterChange: (nextFi: string) => void;
  onToggleOpen: () => void;
  onSelectAccount: (accountId: string) => void;
}

export function AccountPickerSection({
  accountPickerBtnId,
  accountPickerRef,
  draftAccountFiFilter,
  draftAccountId,
  selectedDraftAccount,
  availableAccounts,
  filteredAccounts,
  accountInstitutions,
  hiddenInactiveCount,
  showInactive,
  isOpen,
  people,
  refDate,
  institutionActiveRanges,
  onToggleInactive,
  onFiFilterChange,
  onToggleOpen,
  onSelectAccount,
}: AccountPickerSectionProps) {
  const selectedStatusLabel = selectedDraftAccount
    ? formatInactiveAccountStatusLabel(
        selectedDraftAccount,
        refDate,
        institutionActiveRanges,
      )
    : null;

  return (
    <>
      <div>
        <div className="flex items-center justify-between mb-0.5 sm:mb-1">
          <label
            htmlFor="asset-modal-fi-filter"
            className="text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400"
          >
            Financial Institution
          </label>
          {hiddenInactiveCount > 0 && (
            <button
              type="button"
              onClick={onToggleInactive}
              className="text-[10.5px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {showInactive
                ? `Hide inactive (${hiddenInactiveCount})`
                : `Show inactive (${hiddenInactiveCount})`}
            </button>
          )}
        </div>
        <select
          id="asset-modal-fi-filter"
          aria-label="Filter accounts by financial institution"
          value={draftAccountFiFilter}
          onChange={(e) => onFiFilterChange(e.target.value)}
          className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        >
          <option value="__ALL__">
            All institutions ({availableAccounts.length})
          </option>
          {accountInstitutions.map((inst) => (
            <option key={inst.name} value={inst.name}>
              {inst.name} ({inst.count})
            </option>
          ))}
        </select>
      </div>

      <div ref={accountPickerRef} className="relative">
        <label
          htmlFor={accountPickerBtnId}
          className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
        >
          Account
        </label>
        <button
          id={accountPickerBtnId}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label="Select account"
          onClick={onToggleOpen}
          className={`w-full text-left rounded-lg sm:rounded-xl border px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer bg-white dark:bg-[#1B2329] ${
            isOpen
              ? "border-blue-500 ring-2 ring-blue-600/20"
              : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          {selectedDraftAccount ? (
            <div className="min-w-0 flex items-center gap-2">
              {renderAssetTypeIcon(
                mapAccountToPortfolioAssetType(selectedDraftAccount),
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                  <span className="truncate">{selectedDraftAccount.name}</span>
                </div>
                <AccountMetaSummary
                  account={selectedDraftAccount}
                  people={people}
                  acctType={mapAccountToPortfolioAssetType(
                    selectedDraftAccount,
                  )}
                  statusLabel={selectedStatusLabel}
                />
              </div>
            </div>
          ) : (
            <span className="text-xs sm:text-sm text-slate-400 dark:text-slate-500">
              Select an account…
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isOpen && (
          <div
            role="listbox"
            aria-label="Accounts"
            className="absolute left-0 right-0 mt-1 z-20 max-h-52 overflow-y-auto thin-scrollbar rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11171B] p-1.5 shadow-xl space-y-1"
          >
            {filteredAccounts.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No accounts found for this institution.
              </div>
            ) : (
              filteredAccounts.map((acct) => (
                <AccountPickerOptionRow
                  key={acct.id}
                  account={acct}
                  isSelected={acct.id === draftAccountId}
                  people={people}
                  refDate={refDate}
                  institutionActiveRanges={institutionActiveRanges}
                  onSelect={onSelectAccount}
                />
              ))
            )}
          </div>
        )}
      </div>
    </>
  );
}

function getValuationRowClassName(
  isDeleted: boolean,
  isOutOfRange: boolean,
  isCurrentSnapshot: boolean,
): string {
  if (isDeleted) return "bg-red-50/70 dark:bg-red-950/30 opacity-75";
  if (isOutOfRange) return "bg-rose-50/55 dark:bg-rose-950/20";
  if (isCurrentSnapshot) {
    return "bg-blue-50/85 dark:bg-blue-950/40 border-l-2 border-l-blue-600 dark:border-l-blue-400";
  }
  return "";
}

function getValuationInputClassName(
  isDeleted: boolean,
  isCurrentSnapshot: boolean,
): string {
  const stateTone = isDeleted
    ? "line-through text-slate-400 dark:text-slate-500 border-red-200 dark:border-red-900"
    : isCurrentSnapshot
      ? "border-blue-400 dark:border-blue-500 font-semibold"
      : "border-slate-200 dark:border-slate-700";
  return `min-h-[28px] sm:min-h-[30px] rounded-md px-2 py-0.5 text-xs text-right ${stateTone}`;
}

function ExistingValuationDateLabel({
  row,
  isCurrentSnapshot,
  isOutOfRange,
}: {
  row: DraftAssetValuationEntry;
  isCurrentSnapshot: boolean;
  isOutOfRange: boolean;
}) {
  const isDeleted = Boolean(row.isDeleted);
  const dateTone = isDeleted
    ? "line-through text-slate-400 dark:text-slate-500"
    : isCurrentSnapshot
      ? "font-semibold text-blue-700 dark:text-blue-300"
      : "font-medium text-slate-800 dark:text-slate-200";

  return (
    <div>
      <div className="flex items-center gap-1.5 leading-tight flex-wrap">
        <span className={`text-xs font-mono tabular-nums ${dateTone}`}>
          {row.date}
        </span>
        {isCurrentSnapshot && !isDeleted && (
          <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">
            Current
          </span>
        )}
        {isOutOfRange && !isDeleted && (
          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
            <span>Outside active range · ignored</span>
          </span>
        )}
        {isDeleted && (
          <span className="text-[9.5px] font-semibold text-red-600 dark:text-red-400">
            Removed on save
          </span>
        )}
      </div>
      {!isDeleted && !isOutOfRange && row.staleSourceDate ? (
        <div className="text-[9.5px] font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-tight">
          From {row.staleSourceDate}
        </div>
      ) : !isDeleted && !row.isRecorded ? (
        <div className="text-[9.5px] text-amber-600 dark:text-amber-400 leading-tight">
          Not recorded
        </div>
      ) : null}
    </div>
  );
}

interface AssetValuationDraftRowProps {
  row: DraftAssetValuationEntry;
  linkedSecurity: FireSecurity | null;
  fmt?: (n: number) => string;
  matchesExisting: boolean;
  isCurrentSnapshot: boolean;
  isOutOfRange: boolean;
  highlightedRowRef?: React.RefObject<HTMLDivElement | null>;
  onChangeDate: (key: string, nextDate: string) => void;
  onChangeAmount: (key: string, nextAmount: string) => void;
  onChangeUnits?: (key: string, nextUnits: string) => void;
  onRemoveNew: (key: string) => void;
  onToggleDelete: (key: string) => void;
}

function ValuationRowActionButton({
  row,
  isOutOfRange,
  onRemoveNew,
  onToggleDelete,
}: {
  row: DraftAssetValuationEntry;
  isOutOfRange: boolean;
  onRemoveNew: (key: string) => void;
  onToggleDelete: (key: string) => void;
}) {
  if (row.isNew) {
    return (
      <button
        type="button"
        aria-label="Remove new valuation row"
        onClick={() => onRemoveNew(row.key)}
        className="w-6 h-6 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    );
  }
  if (!row.isRecorded) return null;

  const isDeleted = Boolean(row.isDeleted);
  const deleteTone = isDeleted
    ? "text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
    : isOutOfRange
      ? "text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/50"
      : "text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40";

  return (
    <button
      type="button"
      aria-label={
        isDeleted
          ? `Undo delete valuation for ${row.date}`
          : `Delete valuation for ${row.date}`
      }
      title={isDeleted ? "Undo delete" : "Delete valuation value"}
      onClick={() => onToggleDelete(row.key)}
      className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${deleteTone}`}
    >
      {isDeleted ? (
        <RotateCcw className="w-3.5 h-3.5" />
      ) : (
        <Trash2 className="w-3.5 h-3.5" />
      )}
    </button>
  );
}

function formatLinkedUnitsHint(
  row: DraftAssetValuationEntry,
  computedSecurityVal: number,
  fmt: (n: number) => string,
): string {
  if (row.units.trim() !== "") return `= ${fmt(computedSecurityVal)}`;
  if (row.amount.trim() !== "")
    return `Legacy: ${fmt(Number(row.amount) || 0)}`;
  return "—";
}

function AssetValuationLinkedUnitsCell({
  row,
  linkedSecurity,
  fmt,
  isDeleted,
  isCurrentSnapshot,
  onChangeUnits,
}: {
  row: DraftAssetValuationEntry;
  linkedSecurity: FireSecurity;
  fmt?: (n: number) => string;
  isDeleted: boolean;
  isCurrentSnapshot: boolean;
  onChangeUnits: (key: string, nextUnits: string) => void;
}) {
  const priceOnDate = row.unitPriceOnDate ?? linkedSecurity.unitPrice;
  const parsedUnits = row.units.trim() === "" ? 0 : parseNonNegUnits(row.units);
  const computedSecurityVal = computeSecurityHoldingValue(
    parsedUnits,
    priceOnDate,
  );

  return (
    <div className="flex flex-col items-end">
      <div className="relative w-24 sm:w-28">
        <NumericInput
          value={row.units.trim() === "" ? null : Number(row.units)}
          min={0}
          step="any"
          disabled={isDeleted}
          allowEmpty
          onEmpty={() => onChangeUnits(row.key, "")}
          onChange={(n) => onChangeUnits(row.key, String(n))}
          ariaLabel={`Units for ${row.date || "new valuation"}`}
          placeholder="units"
          className="w-full"
          inputClassName={getValuationInputClassName(
            isDeleted,
            isCurrentSnapshot,
          )}
        />
      </div>
      {!isDeleted && fmt && (
        <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
          {formatLinkedUnitsHint(row, computedSecurityVal, fmt)}
        </span>
      )}
    </div>
  );
}

function AssetValuationManualCell({
  row,
  isDeleted,
  isCurrentSnapshot,
  onChangeAmount,
}: {
  row: DraftAssetValuationEntry;
  isDeleted: boolean;
  isCurrentSnapshot: boolean;
  onChangeAmount: (key: string, nextAmount: string) => void;
}) {
  return (
    <div className="relative w-24 sm:w-28">
      <NumericInput
        value={row.amount.trim() === "" ? null : Number(row.amount)}
        min={0}
        step={1}
        disabled={isDeleted}
        allowEmpty
        onEmpty={() => onChangeAmount(row.key, "")}
        onChange={(n) => onChangeAmount(row.key, String(Math.round(n)))}
        ariaLabel={`Balance for ${row.date || "new valuation"}`}
        placeholder={row.isRecorded ? "0" : "—"}
        className="w-full"
        inputClassName={getValuationInputClassName(
          isDeleted,
          isCurrentSnapshot,
        )}
      />
    </div>
  );
}

function AssetValuationDraftRow({
  row,
  linkedSecurity,
  fmt,
  matchesExisting,
  isCurrentSnapshot,
  isOutOfRange,
  highlightedRowRef,
  onChangeDate,
  onChangeAmount,
  onChangeUnits,
  onRemoveNew,
  onToggleDelete,
}: AssetValuationDraftRowProps) {
  const isDeleted = Boolean(row.isDeleted);

  return (
    <div
      ref={isCurrentSnapshot ? highlightedRowRef : undefined}
      className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${getValuationRowClassName(isDeleted, isOutOfRange, isCurrentSnapshot)}`}
    >
      <div className="min-w-0 flex-1">
        {row.isNew ? (
          <div className="flex flex-col">
            <input
              type="date"
              aria-label="New valuation date"
              value={row.date}
              onChange={(e) => onChangeDate(row.key, e.target.value)}
              className="max-w-[138px] min-h-[28px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-md px-1.5 py-0.5 text-[11.5px] font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            {matchesExisting && (
              <span className="text-[9.5px] text-amber-600 dark:text-amber-400 mt-0.5">
                Updates existing {row.date} snapshot
              </span>
            )}
          </div>
        ) : (
          <ExistingValuationDateLabel
            row={row}
            isCurrentSnapshot={isCurrentSnapshot}
            isOutOfRange={isOutOfRange}
          />
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {linkedSecurity && onChangeUnits ? (
          <AssetValuationLinkedUnitsCell
            row={row}
            linkedSecurity={linkedSecurity}
            fmt={fmt}
            isDeleted={isDeleted}
            isCurrentSnapshot={isCurrentSnapshot}
            onChangeUnits={onChangeUnits}
          />
        ) : (
          <AssetValuationManualCell
            row={row}
            isDeleted={isDeleted}
            isCurrentSnapshot={isCurrentSnapshot}
            onChangeAmount={onChangeAmount}
          />
        )}
        <ValuationRowActionButton
          row={row}
          isOutOfRange={isOutOfRange}
          onRemoveNew={onRemoveNew}
          onToggleDelete={onToggleDelete}
        />
      </div>
    </div>
  );
}

interface ValuationsHistorySectionProps {
  rows: DraftAssetValuationEntry[];
  linkedSecurity?: FireSecurity | null;
  fmt?: (n: number) => string;
  highlightedValuationId: string | null;
  highlightedRowRef: React.RefObject<HTMLDivElement | null>;
  selectedDraftAccount: FireAccount | null;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  onAddRow: () => void;
  onChangeDate: (key: string, nextDate: string) => void;
  onChangeAmount: (key: string, nextAmount: string) => void;
  onChangeUnits?: (key: string, nextUnits: string) => void;
  onRemoveNew: (key: string) => void;
  onToggleDelete: (key: string) => void;
}

export function ValuationsHistorySection({
  rows,
  linkedSecurity = null,
  fmt,
  highlightedValuationId,
  highlightedRowRef,
  selectedDraftAccount,
  institutionActiveRanges,
  onAddRow,
  onChangeDate,
  onChangeAmount,
  onChangeUnits,
  onRemoveNew,
  onToggleDelete,
}: ValuationsHistorySectionProps) {
  return (
    <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {linkedSecurity
            ? `Unit History (${rows.length})`
            : `Valuations (${rows.length})`}
        </span>
        <button
          type="button"
          onClick={onAddRow}
          className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3 shrink-0" />
          <span>Add valuation</span>
        </button>
      </div>

      <div className="rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] max-h-40 sm:max-h-48 overflow-y-auto thin-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80">
        {rows.map((row) => {
          const matchesExisting =
            row.isNew &&
            rows.some((other) => !other.isNew && other.date === row.date);
          const isCurrentSnapshot =
            !row.isNew &&
            Boolean(highlightedValuationId) &&
            row.valuationId === highlightedValuationId;
          const rowActiveStatus =
            !row.isNew && selectedDraftAccount && row.date
              ? getEffectiveAccountActiveStatus(
                  selectedDraftAccount,
                  row.date,
                  institutionActiveRanges,
                )
              : null;
          const isOutOfRange =
            !row.isNew &&
            row.isRecorded &&
            Boolean(rowActiveStatus && !rowActiveStatus.isActive);

          return (
            <AssetValuationDraftRow
              key={row.key}
              row={row}
              linkedSecurity={linkedSecurity}
              fmt={fmt}
              matchesExisting={matchesExisting}
              isCurrentSnapshot={isCurrentSnapshot}
              isOutOfRange={isOutOfRange}
              highlightedRowRef={highlightedRowRef}
              onChangeDate={onChangeDate}
              onChangeAmount={onChangeAmount}
              onChangeUnits={onChangeUnits}
              onRemoveNew={onRemoveNew}
              onToggleDelete={onToggleDelete}
            />
          );
        })}
      </div>
    </div>
  );
}

export function SecurityPickerSection({
  securities,
  selectedSecurityId,
  unitsStr,
  currency,
  defaultDate,
  fmt,
  onSelectSecurity,
  onChangeUnits,
  onCreateInlineSecurity,
}: {
  securities: FireSecurity[];
  selectedSecurityId: string;
  unitsStr: string;
  currency: string;
  defaultDate: string;
  fmt: (n: number) => string;
  onSelectSecurity: (id: string) => void;
  onChangeUnits: (nextUnits: string) => void;
  onCreateInlineSecurity: (sec: FireSecurity) => void;
}) {
  const [showQuickCreate, setShowQuickCreate] = useState(
    securities.length === 0,
  );
  const [quickSymbol, setQuickSymbol] = useState("");
  const [quickName, setQuickName] = useState("");
  const [quickPrice, setQuickPrice] = useState("");

  const selectedSec =
    securities.find((s) => s.id === selectedSecurityId) ?? null;
  const safeUnits = unitsStr.trim() === "" ? 0 : parseNonNegUnits(unitsStr);
  const computedValue = selectedSec
    ? computeSecurityHoldingValue(safeUnits, selectedSec.unitPrice)
    : 0;

  const sortedSecurities = [...securities].sort((a, b) =>
    a.symbol.localeCompare(b.symbol, undefined, { sensitivity: "base" }),
  );

  const handleQuickCreate = () => {
    const cleanSymbol = quickSymbol.trim().toUpperCase();
    const cleanName = quickName.trim();
    if (!cleanSymbol || !cleanName) return;
    const rawPrice = Number(quickPrice);
    const cleanPrice = Number.isFinite(rawPrice)
      ? Math.max(0, Math.round(rawPrice * 1e6) / 1e6)
      : 0;
    const created: FireSecurity = {
      id: generateId("sec"),
      symbol: cleanSymbol,
      name: cleanName,
      unitPrice: cleanPrice,
      priceAsOfDate: defaultDate || getTodayIsoDate(),
    };
    onCreateInlineSecurity(created);
    setQuickSymbol("");
    setQuickName("");
    setQuickPrice("");
    setShowQuickCreate(false);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#161D22] p-2.5 sm:p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          <LineChart className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Tracked Stock / ETF</span>
        </span>
        {securities.length > 0 && (
          <button
            type="button"
            onClick={() => setShowQuickCreate((prev) => !prev)}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
          >
            {showQuickCreate ? (
              <>
                <X className="w-3 h-3" />
                Cancel new
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                New Stock / ETF
              </>
            )}
          </button>
        )}
      </div>

      {securities.length > 0 && (
        <select
          aria-label="Select tracked Stock or ETF"
          value={selectedSecurityId}
          onChange={(e) => onSelectSecurity(e.target.value)}
          className="w-full min-h-[34px] sm:min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        >
          <option value="">Choose a Stock or ETF…</option>
          {sortedSecurities.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.symbol} — {sec.name} ({currency} {sec.unitPrice.toFixed(2)})
            </option>
          ))}
        </select>
      )}

      {showQuickCreate && (
        <div className="rounded-lg border border-blue-200/80 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-2.5 space-y-2">
          <p className="text-[10.5px] font-semibold text-blue-900 dark:text-blue-200">
            Quick Add Stock / ETF
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            <input
              type="text"
              value={quickSymbol}
              onChange={(e) => setQuickSymbol(e.target.value)}
              placeholder="Ticker (e.g. XEQT.TO)"
              aria-label="New ticker symbol"
              className="min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Name"
              aria-label="New security name"
              className="min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <NumericInput
              value={quickPrice.trim() === "" ? null : Number(quickPrice)}
              min={0}
              step={0.01}
              allowEmpty
              onEmpty={() => setQuickPrice("")}
              onChange={(n) => setQuickPrice(String(n))}
              placeholder={`Price (${currency})`}
              ariaLabel="New security unit price"
              className="w-full"
              inputClassName="min-h-[32px] rounded-lg px-2 py-1 text-xs text-right"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!quickSymbol.trim() || !quickName.trim()}
              onClick={handleQuickCreate}
              className="min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-[11px] font-medium cursor-pointer"
            >
              Create & Select
            </button>
          </div>
        </div>
      )}

      {selectedSec && (
        <div className="grid grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)] gap-2 items-center pt-0.5">
          <div>
            <label
              htmlFor="linked-asset-units-input"
              className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
            >
              Shares / Units Held
            </label>
            <NumericInput
              id="linked-asset-units-input"
              value={unitsStr.trim() === "" ? null : Number(unitsStr)}
              min={0}
              step="any"
              allowEmpty
              onEmpty={() => onChangeUnits("")}
              onChange={(n) => onChangeUnits(String(n))}
              placeholder="0"
              className="w-full"
              inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs sm:text-sm text-right"
            />
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 text-right sm:text-left">
            <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Calculated Holding Value
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50">
              {fmt(computedValue)}
            </p>
            <p className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400">
              {formatSecurityUnits(safeUnits)} × {currency}{" "}
              {selectedSec.unitPrice.toFixed(2)} ({selectedSec.priceAsOfDate})
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function InheritedAllocationsBanner({
  security,
  overrideAllocations,
  onToggleOverride,
}: {
  security: FireSecurity;
  overrideAllocations: boolean;
  onToggleOverride: (override: boolean) => void;
}) {
  const classLabels = (security.allocations ?? [])
    .map((a) => {
      const def = STANDARD_ASSET_CLASSES.find((c) => c.id === a.assetClassId);
      return def ? `${def.shortName} ${a.percentage}%` : null;
    })
    .filter(Boolean);
  const geoLabels = (security.geographyAllocations ?? [])
    .map((g) => {
      const def = STANDARD_GEOGRAPHIES.find((c) => c.id === g.geographyId);
      return def ? `${def.shortName} ${g.percentage}%` : null;
    })
    .filter(Boolean);

  return (
    <div className="pt-1.5 sm:pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
            Allocations (
            {overrideAllocations
              ? "Custom Override"
              : `Inherited from ${security.symbol}`}
            )
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideAllocations}
              onChange={(e) => onToggleOverride(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
            />
            <span>Override for this holding</span>
          </label>
        </div>
        {!overrideAllocations && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
            <p>
              Asset Class:{" "}
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {classLabels.length > 0
                  ? classLabels.join(" · ")
                  : "Unallocated"}
              </span>
            </p>
            {geoLabels.length > 0 && (
              <p>
                Geography:{" "}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {geoLabels.join(" · ")}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AllocationPercentRow({
  id,
  name,
  color,
  currentRaw,
  total,
  ariaSuffix,
  onSetValue,
}: {
  id: string;
  name: string;
  color: string;
  currentRaw: string;
  total: number;
  ariaSuffix: string;
  onSetValue: (id: string, value: string) => void;
}) {
  const currentVal = Number(currentRaw);
  const otherSum =
    total - (Number.isFinite(currentVal) && currentVal > 0 ? currentVal : 0);
  const remaining = Math.max(0, Math.round((100 - otherSum) * 100) / 100);

  return (
    <div className="flex items-center gap-2">
      <span
        className="w-2.5 h-2.5 rounded-xs shrink-0"
        style={{ backgroundColor: color }}
      />
      <span className="text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-200 flex-1 truncate">
        {name}
      </span>
      {remaining > 0 && currentVal !== remaining && (
        <button
          type="button"
          onClick={() => onSetValue(id, String(remaining))}
          className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
        >
          Fill {remaining}%
        </button>
      )}
      <div className="relative w-20 sm:w-24 shrink-0">
        <NumericInput
          value={currentRaw.trim() === "" ? null : Number(currentRaw)}
          min={0}
          max={100}
          step="any"
          noPrivacy
          allowEmpty
          onEmpty={() => onSetValue(id, "")}
          onChange={(n) => onSetValue(id, String(n))}
          ariaLabel={`${name} ${ariaSuffix}`}
          placeholder="0"
          className="w-full"
          inputClassName="min-h-[30px] sm:min-h-[34px] pl-2 pr-5 py-0.5 sm:py-1 text-right"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-slate-400">
          %
        </span>
      </div>
    </div>
  );
}

function getAllocationStatusTone(overLimit: boolean, total: number): string {
  if (overLimit) return "text-red-600 dark:text-red-400";
  if (Math.abs(total - 100) < 0.01) {
    return "text-emerald-600 dark:text-emerald-400";
  }
  return "text-slate-500 dark:text-slate-400";
}

export function AssetAllocationsSection({
  draftAllocations,
  total,
  overLimit,
  activePresetId,
  onReplaceAll,
  onSetValue,
}: {
  draftAllocations: Record<string, string>;
  total: number;
  overLimit: boolean;
  activePresetId: string | null;
  onReplaceAll: (next: Record<string, string>) => void;
  onSetValue: (id: string, value: string) => void;
}) {
  const statusText = overLimit
    ? `${total.toFixed(0)}% (max 100%)`
    : Math.abs(total - 100) < 0.01
      ? "100% allocated"
      : `${total.toFixed(0)}% allocated · ${(100 - total).toFixed(0)}% unallocated`;

  return (
    <div className="pt-1.5 sm:pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 sm:space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Asset Class Allocations
        </span>
        <span
          className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums font-medium ${getAllocationStatusTone(overLimit, total)}`}
        >
          {statusText}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
        {ASSET_CLASS_ALLOCATION_PRESETS.map((preset) => {
          const isSelected = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                const next: Record<string, string> = {};
                for (const [k, v] of Object.entries(preset.values)) {
                  if (v && v > 0) next[k] = String(v);
                }
                onReplaceAll(next);
              }}
              className={`px-2 py-0.5 rounded-md border text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? "bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
        {total > 0 && (
          <button
            type="button"
            onClick={() => onReplaceAll({})}
            className="ml-auto text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        {STANDARD_ASSET_CLASSES.map((ac) => (
          <AllocationPercentRow
            key={ac.id}
            id={ac.id}
            name={ac.name}
            color={ac.color}
            currentRaw={draftAllocations[ac.id] ?? ""}
            total={total}
            ariaSuffix="allocation percentage"
            onSetValue={onSetValue}
          />
        ))}
      </div>
    </div>
  );
}

export function GeographyAllocationsSection({
  isOpen,
  draftGeoAllocations,
  total,
  overLimit,
  onToggleOpen,
  onReplaceAll,
  onSetValue,
}: {
  isOpen: boolean;
  draftGeoAllocations: Record<string, string>;
  total: number;
  overLimit: boolean;
  onToggleOpen: () => void;
  onReplaceAll: (next: Record<string, string>) => void;
  onSetValue: (id: string, value: string) => void;
}) {
  const statusText =
    total > 0
      ? overLimit
        ? `${total.toFixed(0)}% (max 100%)`
        : `${total.toFixed(0)}% assigned`
      : "Unspecified";

  return (
    <div className="pt-1.5 sm:pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 sm:space-y-2">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
      >
        <span className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200">
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          )}
          <Globe className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
          <span>Geography (Optional)</span>
        </span>
        <span
          className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums font-medium ${getAllocationStatusTone(overLimit, total)}`}
        >
          {statusText}
        </span>
      </button>

      {isOpen && (
        <div className="space-y-1.5 sm:space-y-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onReplaceAll({ canada: "100" })}
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              100% Canada
            </button>
            <button
              type="button"
              onClick={() => onReplaceAll({ us: "100" })}
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              100% US
            </button>
            <button
              type="button"
              onClick={() =>
                onReplaceAll({
                  canada: "30",
                  us: "45",
                  intl_developed: "20",
                  emerging: "5",
                })
              }
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Global Mix
            </button>
            {total > 0 && (
              <button
                type="button"
                onClick={() => onReplaceAll({})}
                className="ml-auto text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="space-y-1 sm:space-y-1.5">
            {STANDARD_GEOGRAPHIES.map((geo) => (
              <AllocationPercentRow
                key={geo.id}
                id={geo.id}
                name={geo.name}
                color={geo.color}
                currentRaw={draftGeoAllocations[geo.id] ?? ""}
                total={total}
                ariaSuffix="geography percentage"
                onSetValue={onSetValue}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
