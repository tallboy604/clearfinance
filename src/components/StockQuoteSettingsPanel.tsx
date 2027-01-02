import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  LineChart,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type React from "react";
import { useEffect, useId, useRef, useState } from "react";
import {
  fetchStockQuote,
  resolveAlphaVantageApiKey,
  resolveFinnhubApiKey,
  resolveStockQuoteProvider,
  STOCK_QUOTE_PROVIDER_LIST,
  type StockQuoteProvider,
  type StockQuoteProviderMeta,
  setStoredAlphaVantageApiKey,
  setStoredFinnhubApiKey,
  setStoredStockQuoteProvider,
} from "../utils/stockQuotes";

const TEST_QUOTE_SYMBOL = "AAPL";

interface ProviderFeedback {
  tone: "success" | "warning" | "error";
  message: string;
}

const FEEDBACK_TEXT_CLASSES: Record<ProviderFeedback["tone"], string> = {
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  error: "text-red-700 dark:text-red-400",
};

interface StockQuoteSettingsPanelProps {
  provider?: StockQuoteProvider;
  alphaVantageApiKey?: string;
  finnhubApiKey?: string;
  onChangeProvider?: (provider: StockQuoteProvider) => void;
  onChangeApiKey?: (provider: StockQuoteProvider, nextKey: string) => void;
  onOpenSecurities?: () => void;
}

interface ProviderKeySectionProps {
  meta: StockQuoteProviderMeta;
  savedKey: string;
  onSaveKey: (provider: StockQuoteProvider, value: string) => string;
  onClearKey: (provider: StockQuoteProvider) => void;
}

function ProviderFeedbackLine({ feedback }: { feedback: ProviderFeedback }) {
  return (
    <p
      className={`text-[11px] sm:text-xs leading-snug inline-flex items-start gap-1 ${FEEDBACK_TEXT_CLASSES[feedback.tone]}`}
    >
      {feedback.tone === "success" ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" />
      ) : (
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
      )}
      <span>{feedback.message}</span>
    </p>
  );
}

function ProviderKeySection({
  meta,
  savedKey,
  onSaveKey,
  onClearKey,
}: ProviderKeySectionProps) {
  const inputId = useId();
  const [draftKey, setDraftKey] = useState(savedKey);
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [feedback, setFeedback] = useState<ProviderFeedback | null>(null);
  const testAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setDraftKey(savedKey);
  }, [savedKey]);

  useEffect(() => {
    return () => {
      testAbortRef.current?.abort();
    };
  }, []);

  const trimmedDraft = draftKey.trim();
  const keyToTest = trimmedDraft || savedKey;
  const hasSavedKey = savedKey.length > 0;
  const hasUnsavedChanges = trimmedDraft !== savedKey;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const next = onSaveKey(meta.id, trimmedDraft);
    setDraftKey(next);
    setFeedback({
      tone: "success",
      message: next
        ? `${meta.label} API key saved in this browser and your ClearFIRE plan JSON.`
        : `${meta.label} API key removed from this browser and your ClearFIRE plan JSON.`,
    });
  };

  const handleClear = () => {
    testAbortRef.current?.abort();
    testAbortRef.current = null;
    setIsTesting(false);
    onClearKey(meta.id);
    setDraftKey("");
    setShowKey(false);
    setFeedback({
      tone: "success",
      message: `${meta.label} API key removed from this browser and your ClearFIRE plan JSON.`,
    });
  };

  const handleTest = async () => {
    if (!keyToTest) return;
    testAbortRef.current?.abort();
    const controller = new AbortController();
    testAbortRef.current = controller;
    setIsTesting(true);
    setFeedback(null);

    const result = await fetchStockQuote(
      TEST_QUOTE_SYMBOL,
      meta.id,
      keyToTest,
      { signal: controller.signal },
    );

    if (testAbortRef.current !== controller) return;
    testAbortRef.current = null;
    setIsTesting(false);

    if (!result.ok) {
      setFeedback({
        tone: result.isRateLimit ? "warning" : "error",
        message: result.error,
      });
      return;
    }

    const dateSuffix = result.quote.asOfDate
      ? ` (${result.quote.asOfDate})`
      : "";
    setFeedback({
      tone: "success",
      message: `${meta.label} connected! ${result.quote.symbol} = $${result.quote.price.toFixed(2)}${dateSuffix}.`,
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="pt-3 sm:pt-4 first:pt-0 space-y-1.5 sm:space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <label
            htmlFor={inputId}
            className="text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {meta.label} API Key
          </label>
          {hasSavedKey ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              Key saved
            </span>
          ) : (
            <span className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Not set
            </span>
          )}
        </div>
        <span className="text-[10.5px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Free tier: {meta.rateLimitSummary}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="relative flex-1 min-w-0 max-w-md">
          <input
            id={inputId}
            type={showKey ? "text" : "password"}
            value={draftKey}
            onChange={(e) => {
              setDraftKey(e.target.value);
              if (feedback) setFeedback(null);
            }}
            placeholder={meta.placeholder}
            autoComplete="off"
            spellCheck={false}
            className="w-full min-h-[36px] sm:min-h-[38px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl pl-2.5 sm:pl-3 pr-9 sm:pr-10 py-1 sm:py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={
              showKey
                ? `Hide ${meta.label} API key`
                : `Show ${meta.label} API key`
            }
            title={
              showKey
                ? `Hide ${meta.label} API key`
                : `Show ${meta.label} API key`
            }
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            {showKey ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={!keyToTest || isTesting}
          aria-label={`Test ${meta.label} API key`}
          title={`Test ${meta.label} connection using ${TEST_QUOTE_SYMBOL} (1 API request)`}
          className="min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-45 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          {isTesting ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{isTesting ? "Testing…" : "Test"}</span>
        </button>

        <button
          type="submit"
          disabled={!hasUnsavedChanges}
          className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <span className="sm:hidden">Save</span>
          <span className="hidden sm:inline">Save Key</span>
        </button>
        {hasSavedKey && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${meta.label} API key`}
            title={`Clear ${meta.label} API key`}
            className="min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
      </div>

      {feedback && <ProviderFeedbackLine feedback={feedback} />}

      <p className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
        <span>{meta.rateLimitDetail}</span>
        <a
          href={meta.signupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          <span className="sm:hidden">Get free key</span>
          <span className="hidden sm:inline">Get a free {meta.label} key</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </p>
    </form>
  );
}

export function StockQuoteSettingsPanel({
  provider,
  alphaVantageApiKey,
  finnhubApiKey,
  onChangeProvider,
  onChangeApiKey,
  onOpenSecurities,
}: StockQuoteSettingsPanelProps) {
  const activeProvider = resolveStockQuoteProvider({
    provider,
    alphaVantageApiKey,
    finnhubApiKey,
  });
  const resolvedKeys: Record<StockQuoteProvider, string> = {
    finnhub: resolveFinnhubApiKey(finnhubApiKey),
    alpha_vantage: resolveAlphaVantageApiKey(alphaVantageApiKey),
  };

  const persistKeyForProvider = (
    targetProvider: StockQuoteProvider,
    value: string,
  ): string => {
    return targetProvider === "finnhub"
      ? setStoredFinnhubApiKey(value)
      : setStoredAlphaVantageApiKey(value);
  };

  const syncFallbackProvider = (
    changedProvider: StockQuoteProvider,
    nextKey: string,
  ) => {
    const otherProvider: StockQuoteProvider =
      changedProvider === "finnhub" ? "alpha_vantage" : "finnhub";
    const activeHasKey = resolvedKeys[activeProvider].length > 0;
    const otherHasKey = resolvedKeys[otherProvider].length > 0;

    if (nextKey && !activeHasKey && activeProvider !== changedProvider) {
      setStoredStockQuoteProvider(changedProvider);
      onChangeProvider?.(changedProvider);
    } else if (!nextKey && activeProvider === changedProvider && otherHasKey) {
      setStoredStockQuoteProvider(otherProvider);
      onChangeProvider?.(otherProvider);
    }
  };

  const handleSaveKey = (
    targetProvider: StockQuoteProvider,
    value: string,
  ): string => {
    const next = persistKeyForProvider(targetProvider, value);
    onChangeApiKey?.(targetProvider, next);
    syncFallbackProvider(targetProvider, next);
    return next;
  };

  const handleClearKey = (targetProvider: StockQuoteProvider) => {
    persistKeyForProvider(targetProvider, "");
    onChangeApiKey?.(targetProvider, "");
    syncFallbackProvider(targetProvider, "");
  };

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 space-y-3 sm:space-y-4">
      <div className="flex items-start justify-between gap-2 sm:gap-3 flex-wrap">
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              Stock Quote API Keys
            </p>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Used only when you manually click to look up or refresh Stock &
              ETF prices. Quotes are never fetched automatically.
            </p>
          </div>
        </div>

        {onOpenSecurities && (
          <button
            type="button"
            onClick={onOpenSecurities}
            className="min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>Open Stocks/ETFs</span>
          </button>
        )}
      </div>

      <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 sm:space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
        {STOCK_QUOTE_PROVIDER_LIST.map((meta) => (
          <ProviderKeySection
            key={meta.id}
            meta={meta}
            savedKey={resolvedKeys[meta.id]}
            onSaveKey={handleSaveKey}
            onClearKey={handleClearKey}
          />
        ))}
      </div>

      <div className="pt-2.5 sm:pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
        <p>
          Keys are saved in both this browser&apos;s local storage and your{" "}
          <span className="font-mono">.cfire.json</span> file so they move with
          your plan. Requests go directly from your browser to the provider.
          Avoid sharing your <span className="font-mono">.cfire.json</span> file
          if it contains your keys.
        </p>
      </div>
    </div>
  );
}
