import { Info, RefreshCw, Search, Trash2, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FirePortfolioAsset, FireSecurity } from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  getTodayIsoDate,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "../utils/fireDefaults";
import {
  computeSecurityHoldingValue,
  formatSecurityUnits,
} from "../utils/firePortfolio";
import {
  buildAllocationDraftMap,
  buildAssetClassAllocations,
  buildGeographyAllocations,
  findActiveAllocationPresetId,
  sumPositiveRecordValues,
} from "../utils/portfolioAssetModalHelpers";
import {
  fetchSecurityNameWithPriority,
  fetchStockQuote,
  resolveQuoteConfigForSymbol,
  STOCK_QUOTE_PROVIDERS,
  type StockQuoteProvider,
} from "../utils/stockQuotes";
import {
  AssetAllocationsSection,
  GeographyAllocationsSection,
} from "./FirePortfolioAssetModalSections";
import { ModalDialog } from "./ModalDialog";
import { NumericInput } from "./NumericInput";

export type SecurityModalRequest =
  { mode: "add" } | { mode: "edit"; security: FireSecurity } | null;

interface FireSecurityModalProps {
  request: SecurityModalRequest;
  currency: string;
  existingSecurities: FireSecurity[];
  linkedAssets: FirePortfolioAsset[];
  defaultDate: string;
  fmt: (val: number) => string;
  onClose: () => void;
  onSaveSecurity: (security: FireSecurity, isNew: boolean) => void;
  onRequestDelete?: (security: FireSecurity) => void;
  stockQuoteProvider?: StockQuoteProvider;
  alphaVantageApiKey?: string;
  finnhubApiKey?: string;
  onGoToQuoteSettings?: () => void;
}

type LookupFeedback = {
  tone: "success" | "warning" | "error";
  message: string;
  missingKey?: boolean;
};

const LOOKUP_FEEDBACK_STYLES: Record<LookupFeedback["tone"], string> = {
  success:
    "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300",
  warning:
    "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300",
  error:
    "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300",
};

function QuoteLookupControls({
  providerLabel,
  isLookingUp,
  disabled,
  feedback,
  onLookup,
  onOpenSettings,
}: {
  providerLabel: string;
  isLookingUp: boolean;
  disabled: boolean;
  feedback: LookupFeedback | null;
  onLookup: () => void;
  onOpenSettings?: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onLookup}
          disabled={disabled}
          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <RefreshCw
            className={`w-3 h-3 shrink-0 ${isLookingUp ? "animate-spin" : ""}`}
          />
          <span>
            {isLookingUp
              ? "Looking up price…"
              : `Lookup price (${providerLabel})`}
          </span>
        </button>
        <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
          Manual lookup only · uses 1 API request
        </span>
      </div>

      {feedback && (
        <LookupFeedbackBanner
          feedback={feedback}
          onOpenSettings={onOpenSettings}
        />
      )}
    </>
  );
}

function LookupFeedbackBanner({
  feedback,
  onOpenSettings,
}: {
  feedback: LookupFeedback;
  onOpenSettings?: () => void;
}) {
  return (
    <div
      className={`text-[11px] rounded-lg px-2.5 py-1.5 border flex flex-wrap items-center justify-between gap-2 ${LOOKUP_FEEDBACK_STYLES[feedback.tone]}`}
    >
      <span>{feedback.message}</span>
      {feedback.missingKey && onOpenSettings && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="font-semibold underline whitespace-nowrap cursor-pointer"
        >
          Open Settings
        </button>
      )}
    </div>
  );
}

function SecurityNameField({
  inputId,
  value,
  isLookingUp,
  disabled,
  onChange,
  onLookup,
}: {
  inputId: string;
  value: string;
  isLookingUp: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onLookup: () => void;
}) {
  return (
    <div>
      <label
        htmlFor={inputId}
        className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
      >
        Fund / Security Name
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={inputId}
          type="text"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g., iShares Core Equity ETF"
          className="flex-1 min-w-0 min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
        <button
          type="button"
          onClick={onLookup}
          disabled={disabled}
          aria-label="Lookup fund or security name"
          title="Lookup fund/security name (prioritizes Finnhub)"
          className="min-h-[34px] sm:min-h-[38px] px-2.5 rounded-lg sm:rounded-xl bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-45 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          {isLookingUp ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Search className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">Lookup</span>
        </button>
      </div>
    </div>
  );
}

function SecurityModalFooter({
  mode,
  canSubmit,
  editingSecurity,
  onClose,
  onRequestDelete,
}: {
  mode: "add" | "edit";
  canSubmit: boolean;
  editingSecurity: FireSecurity | null;
  onClose: () => void;
  onRequestDelete?: (security: FireSecurity) => void;
}) {
  return (
    <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
      <div>
        {editingSecurity && onRequestDelete && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestDelete(editingSecurity);
            }}
            className="min-h-[32px] sm:min-h-[34px] px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 ml-auto">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[32px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-[32px] sm:min-h-[34px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          {mode === "add" ? "Add Stock / ETF" : "Save Stock / ETF"}
        </button>
      </div>
    </div>
  );
}

function SecurityModalHeader({
  mode,
  editingSecurity,
  linkedAssetsCount,
  onClose,
}: {
  mode: "add" | "edit";
  editingSecurity: FireSecurity | null;
  linkedAssetsCount: number;
  onClose: () => void;
}) {
  return (
    <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
      <div className="min-w-0">
        <h2
          id="fire-security-modal-title"
          className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
        >
          {mode === "add" ? "Add Stock / ETF" : "Edit Stock / ETF"}
        </h2>
        {editingSecurity && (
          <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {editingSecurity.symbol} ·{" "}
            {linkedAssetsCount === 0
              ? "Not mapped to any assets yet"
              : `${linkedAssetsCount} mapped ${linkedAssetsCount === 1 ? "holding" : "holdings"}`}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close modal"
        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function FireSecurityModal({
  request,
  currency,
  existingSecurities,
  linkedAssets,
  defaultDate,
  fmt,
  onClose,
  onSaveSecurity,
  onRequestDelete,
  stockQuoteProvider,
  alphaVantageApiKey,
  finnhubApiKey,
  onGoToQuoteSettings,
}: FireSecurityModalProps) {
  const symbolInputId = useId();
  const nameInputId = useId();
  const priceInputId = useId();
  const dateInputId = useId();
  const notesInputId = useId();

  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [unitPriceStr, setUnitPriceStr] = useState("");
  const [priceAsOfDate, setPriceAsOfDate] = useState("");
  const [notes, setNotes] = useState("");
  const [draftAllocations, setDraftAllocations] = useState<
    Record<string, string>
  >({});
  const [draftGeoAllocations, setDraftGeoAllocations] = useState<
    Record<string, string>
  >({});
  const [showGeoSection, setShowGeoSection] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isLookingUpName, setIsLookingUpName] = useState(false);
  const [nameLookupFeedback, setNameLookupFeedback] =
    useState<LookupFeedback | null>(null);
  const [lookupFeedback, setLookupFeedback] = useState<LookupFeedback | null>(
    null,
  );
  const lookupAbortRef = useRef<AbortController | null>(null);
  const nameLookupAbortRef = useRef<AbortController | null>(null);

  const mode = request?.mode ?? null;
  const editingSecurity = request?.mode === "edit" ? request.security : null;

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
      nameLookupAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    lookupAbortRef.current?.abort();
    lookupAbortRef.current = null;
    nameLookupAbortRef.current?.abort();
    nameLookupAbortRef.current = null;
    setIsLookingUp(false);
    setIsLookingUpName(false);
    setLookupFeedback(null);
    setNameLookupFeedback(null);
    if (!request) return;
    if (request.mode === "add") {
      setSymbol("");
      setName("");
      setUnitPriceStr("");
      setPriceAsOfDate(defaultDate || getTodayIsoDate());
      setNotes("");
      setDraftAllocations({});
      setDraftGeoAllocations({});
      setShowGeoSection(false);
      return;
    }

    const sec = request.security;
    setSymbol(sec.symbol);
    setName(sec.name);
    setUnitPriceStr(
      Number.isFinite(sec.unitPrice) ? String(sec.unitPrice) : "",
    );
    setPriceAsOfDate(sec.priceAsOfDate || defaultDate || getTodayIsoDate());
    setNotes(sec.notes ?? "");
    setDraftAllocations(
      buildAllocationDraftMap(
        sec.allocations,
        (a: { assetClassId: string }) => a.assetClassId,
      ),
    );
    setDraftGeoAllocations(
      buildAllocationDraftMap(
        sec.geographyAllocations,
        (g: { geographyId: string }) => g.geographyId,
      ),
    );
    setShowGeoSection((sec.geographyAllocations?.length ?? 0) > 0);
  }, [defaultDate, request]);

  const draftAllocationTotal = useMemo(
    () => sumPositiveRecordValues(draftAllocations, STANDARD_ASSET_CLASSES),
    [draftAllocations],
  );
  const draftAllocationOverLimit = draftAllocationTotal > 100.001;
  const activeAllocationPresetId = useMemo(
    () => findActiveAllocationPresetId(draftAllocations),
    [draftAllocations],
  );

  const draftGeoTotal = useMemo(
    () => sumPositiveRecordValues(draftGeoAllocations, STANDARD_GEOGRAPHIES),
    [draftGeoAllocations],
  );
  const draftGeoOverLimit = draftGeoTotal > 100.001;

  const trimmedSymbol = symbol.trim().toUpperCase();
  const duplicateSymbol = useMemo(
    () =>
      Boolean(
        trimmedSymbol &&
          existingSecurities.some(
            (s) =>
              s.id !== editingSecurity?.id &&
              s.symbol.trim().toUpperCase() === trimmedSymbol,
          ),
      ),
    [editingSecurity?.id, existingSecurities, trimmedSymbol],
  );

  const totalLinkedUnits = useMemo(
    () =>
      linkedAssets.reduce(
        (sum, a) =>
          sum + (Number.isFinite(a.units) ? Math.max(0, a.units ?? 0) : 0),
        0,
      ),
    [linkedAssets],
  );

  const parsedPrice = Number(unitPriceStr);
  const safePrice = Number.isFinite(parsedPrice) ? Math.max(0, parsedPrice) : 0;
  const previewTotalValue = computeSecurityHoldingValue(
    totalLinkedUnits,
    safePrice,
  );

  if (!request || !mode) return null;

  const canSubmit =
    Boolean(trimmedSymbol) &&
    Boolean(name.trim()) &&
    !draftAllocationOverLimit &&
    !draftGeoOverLimit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const allocations = buildAssetClassAllocations(draftAllocations);
    const geographyAllocations = buildGeographyAllocations(draftGeoAllocations);
    const trimmedNotes = notes.trim();
    const cleanPrice = Math.round(safePrice * 1e6) / 1e6;

    const nextSecurity: FireSecurity = {
      id: editingSecurity?.id ?? generateId("sec"),
      symbol: trimmedSymbol,
      name: name.trim(),
      unitPrice: cleanPrice,
      priceAsOfDate: priceAsOfDate || getTodayIsoDate(),
      ...(allocations.length > 0 ? { allocations } : {}),
      ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    };

    onSaveSecurity(nextSecurity, mode === "add");
    onClose();
  };

  const priceQuoteConfig = resolveQuoteConfigForSymbol(trimmedSymbol, {
    provider: stockQuoteProvider,
    alphaVantageApiKey,
    finnhubApiKey,
  });

  const handleLookupPrice = async () => {
    const { provider, apiKey, meta } = resolveQuoteConfigForSymbol(
      trimmedSymbol,
      {
        provider: stockQuoteProvider,
        alphaVantageApiKey,
        finnhubApiKey,
      },
    );
    if (!apiKey) {
      setLookupFeedback({
        tone: "warning",
        message: `Add your ${meta.label} API key in Settings → Stock Quotes to look up prices.`,
        missingKey: true,
      });
      return;
    }

    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;
    setIsLookingUp(true);
    setLookupFeedback(null);

    const result = await fetchStockQuote(trimmedSymbol, provider, apiKey, {
      signal: controller.signal,
    });

    if (lookupAbortRef.current !== controller) return;
    lookupAbortRef.current = null;
    setIsLookingUp(false);

    if (!result.ok) {
      setLookupFeedback({
        tone: result.isRateLimit ? "warning" : "error",
        message: result.error,
      });
      return;
    }

    setUnitPriceStr(String(result.quote.price));
    if (result.quote.asOfDate) {
      setPriceAsOfDate(result.quote.asOfDate);
    }
    setLookupFeedback({
      tone: "success",
      message: result.quote.asOfDate
        ? `Fetched price from ${meta.label} (${result.quote.asOfDate}). Save to apply.`
        : `Fetched price from ${meta.label}. Save to apply.`,
    });
  };

  const handleLookupName = async () => {
    nameLookupAbortRef.current?.abort();
    const controller = new AbortController();
    nameLookupAbortRef.current = controller;
    setIsLookingUpName(true);
    setNameLookupFeedback(null);

    const result = await fetchSecurityNameWithPriority(
      trimmedSymbol,
      {
        provider: stockQuoteProvider,
        alphaVantageApiKey,
        finnhubApiKey,
      },
      { signal: controller.signal },
    );

    if (nameLookupAbortRef.current !== controller) return;
    nameLookupAbortRef.current = null;
    setIsLookingUpName(false);

    if (!result.ok) {
      setNameLookupFeedback({
        tone: result.isRateLimit || result.missingKey ? "warning" : "error",
        message: result.error,
        missingKey: result.missingKey,
      });
      return;
    }

    setName(result.name);
    setNameLookupFeedback({
      tone: "success",
      message: `Found name via ${STOCK_QUOTE_PROVIDERS[result.provider].label}. Save to apply.`,
    });
  };

  return (
    <ModalDialog
      open={Boolean(request && mode)}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      panelClassName="max-h-[92vh] sm:max-h-[88vh] rounded-xl sm:rounded-2xl"
      ariaLabelledBy="fire-security-modal-title"
    >
      <SecurityModalHeader
        mode={mode}
        editingSecurity={editingSecurity}
        linkedAssetsCount={linkedAssets.length}
        onClose={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto thin-scrollbar p-3 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5 sm:space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-[140px_minmax(0,1fr)] gap-2">
            <div>
              <label
                htmlFor={symbolInputId}
                className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
              >
                Ticker Symbol
              </label>
              <input
                id={symbolInputId}
                type="text"
                required
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                onBlur={() => setSymbol(trimmedSymbol)}
                placeholder="e.g., XEQT.TO"
                className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <SecurityNameField
              inputId={nameInputId}
              value={name}
              isLookingUp={isLookingUpName}
              disabled={isLookingUpName || !trimmedSymbol}
              onChange={setName}
              onLookup={() => void handleLookupName()}
            />
          </div>

          {nameLookupFeedback && (
            <LookupFeedbackBanner
              feedback={nameLookupFeedback}
              onOpenSettings={
                onGoToQuoteSettings
                  ? () => {
                      onClose();
                      onGoToQuoteSettings();
                    }
                  : undefined
              }
            />
          )}

          {duplicateSymbol && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-2.5 py-1.5">
              Another tracked stock/ETF already uses the symbol{" "}
              <span className="font-mono font-semibold">{trimmedSymbol}</span>.
            </p>
          )}

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={priceInputId}
                  className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
                >
                  Unit Price ({currency})
                </label>
                <NumericInput
                  id={priceInputId}
                  value={
                    unitPriceStr.trim() === "" ? null : Number(unitPriceStr)
                  }
                  min={0}
                  step={0.01}
                  required
                  allowEmpty
                  onEmpty={() => setUnitPriceStr("")}
                  onChange={(n) => setUnitPriceStr(String(n))}
                  placeholder="0.00"
                  className="w-full"
                  inputClassName="min-h-[34px] sm:min-h-[38px] rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-right"
                />
              </div>

              <div>
                <label
                  htmlFor={dateInputId}
                  className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
                >
                  Price As Of
                </label>
                <input
                  id={dateInputId}
                  type="date"
                  required
                  value={priceAsOfDate}
                  onChange={(e) => setPriceAsOfDate(e.target.value)}
                  className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
            </div>

            <QuoteLookupControls
              providerLabel={priceQuoteConfig.meta.label}
              isLookingUp={isLookingUp}
              disabled={isLookingUp || !trimmedSymbol}
              feedback={lookupFeedback}
              onLookup={() => void handleLookupPrice()}
              onOpenSettings={
                onGoToQuoteSettings
                  ? () => {
                      onClose();
                      onGoToQuoteSettings();
                    }
                  : undefined
              }
            />
          </div>

          <div>
            <label
              htmlFor={notesInputId}
              className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
            >
              Notes (Optional)
            </label>
            <input
              id={notesInputId}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., TSX listed all-in-one ETF"
              className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <AssetAllocationsSection
            draftAllocations={draftAllocations}
            total={draftAllocationTotal}
            overLimit={draftAllocationOverLimit}
            activePresetId={activeAllocationPresetId}
            onReplaceAll={setDraftAllocations}
            onSetValue={(id, value) =>
              setDraftAllocations((prev) => ({ ...prev, [id]: value }))
            }
          />

          <GeographyAllocationsSection
            isOpen={showGeoSection}
            draftGeoAllocations={draftGeoAllocations}
            total={draftGeoTotal}
            overLimit={draftGeoOverLimit}
            onToggleOpen={() => setShowGeoSection((prev) => !prev)}
            onReplaceAll={setDraftGeoAllocations}
            onSetValue={(id, value) =>
              setDraftGeoAllocations((prev) => ({ ...prev, [id]: value }))
            }
          />

          {mode === "edit" && linkedAssets.length > 0 && (
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 flex items-start gap-2 text-[11px] text-blue-900 dark:text-blue-200">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <span>
                Saving updates{" "}
                <strong className="font-semibold">
                  {linkedAssets.length} mapped{" "}
                  {linkedAssets.length === 1 ? "holding" : "holdings"}
                </strong>{" "}
                ({formatSecurityUnits(totalLinkedUnits)} units total →{" "}
                <span className="font-mono font-semibold tabular-nums">
                  {fmt(previewTotalValue)}
                </span>
                ).
              </span>
            </div>
          )}
        </div>

        <SecurityModalFooter
          mode={mode}
          canSubmit={canSubmit}
          editingSecurity={editingSecurity}
          onClose={onClose}
          onRequestDelete={onRequestDelete}
        />
      </form>
    </ModalDialog>
  );
}
