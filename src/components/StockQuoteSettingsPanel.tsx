import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LineChart,
  Trash2,
} from "lucide-react";
import type React from "react";
import { useEffect, useId, useState } from "react";
import {
  resolveAlphaVantageApiKey,
  resolveFinnhubApiKey,
  resolveStockQuoteProvider,
  STOCK_QUOTE_PROVIDER_LIST,
  STOCK_QUOTE_PROVIDERS,
  type StockQuoteProvider,
  setStoredAlphaVantageApiKey,
  setStoredFinnhubApiKey,
  setStoredStockQuoteProvider,
} from "../utils/stockQuotes";

interface StockQuoteSettingsPanelProps {
  provider?: StockQuoteProvider;
  alphaVantageApiKey?: string;
  finnhubApiKey?: string;
  onChangeProvider?: (provider: StockQuoteProvider) => void;
  onChangeApiKey?: (provider: StockQuoteProvider, nextKey: string) => void;
  onOpenSecurities?: () => void;
}

export function StockQuoteSettingsPanel({
  provider,
  alphaVantageApiKey,
  finnhubApiKey,
  onChangeProvider,
  onChangeApiKey,
  onOpenSecurities,
}: StockQuoteSettingsPanelProps) {
  const inputId = useId();
  const activeProvider = resolveStockQuoteProvider({
    provider,
    alphaVantageApiKey,
    finnhubApiKey,
  });
  const activeMeta = STOCK_QUOTE_PROVIDERS[activeProvider];
  const resolvedKeys: Record<StockQuoteProvider, string> = {
    finnhub: resolveFinnhubApiKey(finnhubApiKey),
    alpha_vantage: resolveAlphaVantageApiKey(alphaVantageApiKey),
  };
  const savedKey = resolvedKeys[activeProvider];

  const [draftKey, setDraftKey] = useState(savedKey);
  const [showKey, setShowKey] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraftKey(savedKey);
  }, [savedKey]);

  const trimmedDraft = draftKey.trim();
  const hasSavedKey = savedKey.length > 0;
  const hasUnsavedChanges = trimmedDraft !== savedKey;

  const persistKeyForProvider = (
    targetProvider: StockQuoteProvider,
    value: string,
  ): string => {
    return targetProvider === "finnhub"
      ? setStoredFinnhubApiKey(value)
      : setStoredAlphaVantageApiKey(value);
  };

  const handleSelectProvider = (nextProvider: StockQuoteProvider) => {
    setStoredStockQuoteProvider(nextProvider);
    setShowKey(false);
    setFeedback(null);
    onChangeProvider?.(nextProvider);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const next = persistKeyForProvider(activeProvider, trimmedDraft);
    onChangeApiKey?.(activeProvider, next);
    setDraftKey(next);
    setFeedback(
      next
        ? `${activeMeta.label} API key saved in this browser and your ClearFIRE plan JSON.`
        : `${activeMeta.label} API key removed from this browser and your ClearFIRE plan JSON.`,
    );
  };

  const handleClear = () => {
    persistKeyForProvider(activeProvider, "");
    onChangeApiKey?.(activeProvider, "");
    setDraftKey("");
    setShowKey(false);
    setFeedback(
      `${activeMeta.label} API key removed from this browser and your ClearFIRE plan JSON.`,
    );
  };

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stock Quote Provider
              </p>
              {hasSavedKey ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {activeMeta.label} key saved
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {activeMeta.label} key not set
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Used only when you manually click to look up or refresh Stock &
              ETF prices. Quotes are never fetched automatically.
            </p>
          </div>
        </div>

        {onOpenSecurities && (
          <button
            type="button"
            onClick={onOpenSecurities}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>Open Stocks & ETFs</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <fieldset
          aria-label="Select stock quote provider"
          className="m-0 inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl"
        >
          {STOCK_QUOTE_PROVIDER_LIST.map((meta) => {
            const isActive = meta.id === activeProvider;
            const hasKey = resolvedKeys[meta.id].length > 0;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => handleSelectProvider(meta.id)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isActive
                    ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <span>{meta.label}</span>
                {hasKey && (
                  <>
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                    />
                    <span className="sr-only">(key configured)</span>
                  </>
                )}
              </button>
            );
          })}
        </fieldset>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Free tier: {activeMeta.rateLimitSummary}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-2.5">
        <div>
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            {activeMeta.label} API Key
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <input
                id={inputId}
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder={activeMeta.placeholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full min-h-[38px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-10 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                title={showKey ? "Hide API key" : "Show API key"}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!hasUnsavedChanges}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                Save Key
              </button>
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {feedback && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">
            {feedback}
          </p>
        )}
      </form>

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        <p>
          Saved in both this browser&apos;s local storage and your{" "}
          <span className="font-mono">.cfire.json</span> file so it moves with
          your plan. Requests go directly from your browser to{" "}
          {activeMeta.label}. Avoid sharing your{" "}
          <span className="font-mono">.cfire.json</span> file if it contains
          your keys.
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{activeMeta.rateLimitDetail}</span>
          <a
            href={activeMeta.signupUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <span>Get a free {activeMeta.label} key</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </p>
      </div>
    </div>
  );
}
