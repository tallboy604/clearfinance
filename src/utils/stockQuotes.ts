import type { StockQuoteProvider } from "../types/fire";
import { normalizeIsoDateOrNull } from "./firePortfolio";

export type { StockQuoteProvider };

export const STOCK_QUOTE_PROVIDER_STORAGE_KEY =
  "clear_fire_stock_quote_provider";

export const ALPHA_VANTAGE_API_KEY_STORAGE_KEY =
  "clear_fire_alpha_vantage_api_key";
export const ALPHA_VANTAGE_ENDPOINT = "https://www.alphavantage.co/query";
export const ALPHA_VANTAGE_SIGNUP_URL =
  "https://www.alphavantage.co/support/#api-key";
export const ALPHA_VANTAGE_BATCH_DELAY_MS = 1100;

export const FINNHUB_API_KEY_STORAGE_KEY = "clear_fire_finnhub_api_key";
export const FINNHUB_ENDPOINT = "https://finnhub.io/api/v1/quote";
export const FINNHUB_SIGNUP_URL = "https://finnhub.io/register";
export const FINNHUB_BATCH_DELAY_MS = 250;

const TICKER_SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.\-^]{0,19}$/;

export interface StockQuoteProviderMeta {
  id: StockQuoteProvider;
  label: string;
  rateLimitSummary: string;
  rateLimitDetail: string;
  signupUrl: string;
  placeholder: string;
  batchDelayMs: number;
}

export const STOCK_QUOTE_PROVIDERS: Readonly<
  Record<StockQuoteProvider, StockQuoteProviderMeta>
> = {
  finnhub: {
    id: "finnhub",
    label: "Finnhub",
    rateLimitSummary: "60 requests/minute",
    rateLimitDetail:
      "Free tier allows 60 requests per minute and works well for US stocks and ETFs (like VOO or AAPL). Some non-US/TSX (.TO) tickers require a paid Finnhub plan.",
    signupUrl: FINNHUB_SIGNUP_URL,
    placeholder: "Paste your Finnhub API key",
    batchDelayMs: FINNHUB_BATCH_DELAY_MS,
  },
  alpha_vantage: {
    id: "alpha_vantage",
    label: "Alpha Vantage",
    rateLimitSummary: "25 requests/day",
    rateLimitDetail:
      "Free tier allows 25 requests per day (1 request/second), including TSX tickers like XEQT.TO.",
    signupUrl: ALPHA_VANTAGE_SIGNUP_URL,
    placeholder: "Paste your Alpha Vantage API key",
    batchDelayMs: ALPHA_VANTAGE_BATCH_DELAY_MS,
  },
};

export const STOCK_QUOTE_PROVIDER_LIST: ReadonlyArray<StockQuoteProviderMeta> =
  [STOCK_QUOTE_PROVIDERS.finnhub, STOCK_QUOTE_PROVIDERS.alpha_vantage];

export interface StockQuote {
  symbol: string;
  price: number;
  asOfDate: string | null;
}

export type QuoteLookupResult =
  | { ok: true; quote: StockQuote }
  | { ok: false; error: string; isRateLimit?: boolean };

export interface SecurityQuoteTarget {
  id: string;
  symbol: string;
}

export interface SecurityQuoteBatchItem {
  id: string;
  symbol: string;
  result: QuoteLookupResult;
}

export interface SecurityQuoteBatchResult {
  results: SecurityQuoteBatchItem[];
  succeededCount: number;
  failedCount: number;
  skippedCount: number;
  rateLimited: boolean;
  cancelled: boolean;
}

export interface StockQuoteDocConfig {
  provider?: StockQuoteProvider;
  alphaVantageApiKey?: string;
  finnhubApiKey?: string;
}

function getBrowserLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStorageString(
  key: string,
  storage?: Pick<Storage, "getItem"> | null,
): string {
  const target = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!target) return "";
  try {
    const raw = target.getItem(key);
    return typeof raw === "string" ? raw.trim() : "";
  } catch {
    return "";
  }
}

function writeStorageString(
  key: string,
  value: string,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): string {
  const trimmed = value.trim();
  const target = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!target) return trimmed;
  try {
    if (!trimmed) {
      target.removeItem(key);
      return "";
    }
    target.setItem(key, trimmed);
    return trimmed;
  } catch {
    return trimmed;
  }
}

function isStockQuoteProvider(value: unknown): value is StockQuoteProvider {
  return value === "alpha_vantage" || value === "finnhub";
}

export function getStoredAlphaVantageApiKey(
  storage?: Pick<Storage, "getItem"> | null,
): string {
  return readStorageString(ALPHA_VANTAGE_API_KEY_STORAGE_KEY, storage);
}

export function setStoredAlphaVantageApiKey(
  apiKey: string,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): string {
  return writeStorageString(ALPHA_VANTAGE_API_KEY_STORAGE_KEY, apiKey, storage);
}

export function hasStoredAlphaVantageApiKey(
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  return getStoredAlphaVantageApiKey(storage).length > 0;
}

export function resolveAlphaVantageApiKey(
  documentApiKey?: string | null,
  storage?: Pick<Storage, "getItem"> | null,
): string {
  const fromDoc =
    typeof documentApiKey === "string" ? documentApiKey.trim() : "";
  return fromDoc || getStoredAlphaVantageApiKey(storage);
}

export function getStoredFinnhubApiKey(
  storage?: Pick<Storage, "getItem"> | null,
): string {
  return readStorageString(FINNHUB_API_KEY_STORAGE_KEY, storage);
}

export function setStoredFinnhubApiKey(
  apiKey: string,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): string {
  return writeStorageString(FINNHUB_API_KEY_STORAGE_KEY, apiKey, storage);
}

export function resolveFinnhubApiKey(
  documentApiKey?: string | null,
  storage?: Pick<Storage, "getItem"> | null,
): string {
  const fromDoc =
    typeof documentApiKey === "string" ? documentApiKey.trim() : "";
  return fromDoc || getStoredFinnhubApiKey(storage);
}

export function getStoredStockQuoteProvider(
  storage?: Pick<Storage, "getItem"> | null,
): StockQuoteProvider | null {
  const raw = readStorageString(STOCK_QUOTE_PROVIDER_STORAGE_KEY, storage);
  return isStockQuoteProvider(raw) ? raw : null;
}

export function setStoredStockQuoteProvider(
  provider: StockQuoteProvider,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): StockQuoteProvider {
  writeStorageString(STOCK_QUOTE_PROVIDER_STORAGE_KEY, provider, storage);
  return provider;
}

export function resolveStockQuoteProvider(
  config: StockQuoteDocConfig = {},
  storage?: Pick<Storage, "getItem"> | null,
): StockQuoteProvider {
  if (isStockQuoteProvider(config.provider)) {
    return config.provider;
  }
  const storedProvider = getStoredStockQuoteProvider(storage);
  if (storedProvider) {
    return storedProvider;
  }
  const hasAv =
    resolveAlphaVantageApiKey(config.alphaVantageApiKey, storage).length > 0;
  const hasFh = resolveFinnhubApiKey(config.finnhubApiKey, storage).length > 0;
  if (hasFh && !hasAv) return "finnhub";
  if (hasAv && !hasFh) return "alpha_vantage";
  return "finnhub";
}

export function resolveProviderApiKey(
  provider: StockQuoteProvider,
  config: StockQuoteDocConfig = {},
  storage?: Pick<Storage, "getItem"> | null,
): string {
  return provider === "finnhub"
    ? resolveFinnhubApiKey(config.finnhubApiKey, storage)
    : resolveAlphaVantageApiKey(config.alphaVantageApiKey, storage);
}

export function resolveActiveQuoteConfig(
  config: StockQuoteDocConfig = {},
  storage?: Pick<Storage, "getItem"> | null,
): {
  provider: StockQuoteProvider;
  apiKey: string;
  meta: StockQuoteProviderMeta;
} {
  const provider = resolveStockQuoteProvider(config, storage);
  return {
    provider,
    apiKey: resolveProviderApiKey(provider, config, storage),
    meta: STOCK_QUOTE_PROVIDERS[provider],
  };
}

export function normalizeTickerSymbol(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function validateTickerSymbol(
  raw: string,
): { ok: true; symbol: string } | { ok: false; error: string } {
  const symbol = normalizeTickerSymbol(raw);
  if (!symbol) {
    return { ok: false, error: "Enter a ticker symbol before looking up." };
  }
  if (!TICKER_SYMBOL_RE.test(symbol)) {
    return {
      ok: false,
      error: `"${symbol}" is not a valid ticker symbol format (use letters, numbers, dots, hyphens, or ^).`,
    };
  }
  return { ok: true, symbol };
}

export function sanitizeQuoteErrorMessage(
  message: string,
  apiKey: string,
): string {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey || !message.includes(trimmedKey)) return message;
  return message.split(trimmedKey).join("[redacted]");
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function roundQuotePrice(price: number): number {
  return Math.round(price * 1e6) / 1e6;
}

function unixSecondsToIsoDate(raw: unknown): string | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  const date = new Date(raw * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return normalizeIsoDateOrNull(date.toISOString().slice(0, 10));
}

function extractAlphaVantageRateLimitMessage(
  record: Record<string, unknown>,
): string | null {
  const note = typeof record.Note === "string" ? record.Note.trim() : "";
  const info =
    typeof record.Information === "string" ? record.Information.trim() : "";
  if (note) {
    return "Alpha Vantage rate limit reached. Free tier allows 1 request/second and 25 requests/day. Wait a moment and try again.";
  }
  if (info) {
    return "Alpha Vantage API limit reached (free tier allows 25 requests/day). Try again later or verify your API key.";
  }
  return null;
}

export function parseAlphaVantageQuoteResponse(
  payload: unknown,
  requestedSymbol: string,
): QuoteLookupResult {
  const normalizedSymbol = normalizeTickerSymbol(requestedSymbol);

  if (!isPlainRecord(payload)) {
    return {
      ok: false,
      error: "Received an unexpected response format from Alpha Vantage.",
    };
  }

  const rateLimitError = extractAlphaVantageRateLimitMessage(payload);
  if (rateLimitError) {
    return { ok: false, error: rateLimitError, isRateLimit: true };
  }

  if (
    typeof payload["Error Message"] === "string" &&
    payload["Error Message"].trim()
  ) {
    return {
      ok: false,
      error: `Alpha Vantage could not find a quote for "${normalizedSymbol}". Verify the ticker symbol (e.g., XEQT.TO or VOO).`,
    };
  }

  const quoteObj = payload["Global Quote"];
  if (!isPlainRecord(quoteObj) || Object.keys(quoteObj).length === 0) {
    return {
      ok: false,
      error: `No quote returned for "${normalizedSymbol}". Verify the ticker symbol (e.g., XEQT.TO or VOO).`,
    };
  }

  const rawPrice = quoteObj["05. price"];
  const priceText =
    typeof rawPrice === "string"
      ? rawPrice.trim()
      : typeof rawPrice === "number"
        ? String(rawPrice)
        : "";
  const parsedPrice = priceText ? Number(priceText) : Number.NaN;

  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return {
      ok: false,
      error: `Alpha Vantage returned an invalid price for "${normalizedSymbol}".`,
    };
  }

  const rawSymbol = quoteObj["01. symbol"];
  const resolvedSymbol =
    typeof rawSymbol === "string" && rawSymbol.trim()
      ? normalizeTickerSymbol(rawSymbol)
      : normalizedSymbol;
  const asOfDate = normalizeIsoDateOrNull(quoteObj["07. latest trading day"]);

  return {
    ok: true,
    quote: {
      symbol: resolvedSymbol,
      price: roundQuotePrice(parsedPrice),
      asOfDate,
    },
  };
}

export function parseFinnhubQuoteResponse(
  payload: unknown,
  requestedSymbol: string,
): QuoteLookupResult {
  const normalizedSymbol = normalizeTickerSymbol(requestedSymbol);

  if (!isPlainRecord(payload)) {
    return {
      ok: false,
      error: "Received an unexpected response format from Finnhub.",
    };
  }

  if (typeof payload.error === "string" && payload.error.trim()) {
    const lower = payload.error.toLowerCase();
    if (lower.includes("limit")) {
      return {
        ok: false,
        error:
          "Finnhub rate limit reached. Free tier allows 60 requests/minute. Wait a moment and try again.",
        isRateLimit: true,
      };
    }
    return {
      ok: false,
      error: `Finnhub could not fetch "${normalizedSymbol}". Verify your API key and confirm this ticker is included in your plan.`,
    };
  }

  const rawPrice = payload.c;
  const parsedPrice =
    typeof rawPrice === "number"
      ? rawPrice
      : typeof rawPrice === "string" && rawPrice.trim()
        ? Number(rawPrice.trim())
        : Number.NaN;

  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return {
      ok: false,
      error: `No quote returned by Finnhub for "${normalizedSymbol}". Check the ticker symbol or note that some non-US/TSX (.TO) tickers require a paid Finnhub plan.`,
    };
  }

  return {
    ok: true,
    quote: {
      symbol: normalizedSymbol,
      price: roundQuotePrice(parsedPrice),
      asOfDate: unixSecondsToIsoDate(payload.t),
    },
  };
}

export function buildAlphaVantageQuoteUrl(
  symbol: string,
  apiKey: string,
): string {
  const url = new URL(ALPHA_VANTAGE_ENDPOINT);
  url.searchParams.set("function", "GLOBAL_QUOTE");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("apikey", apiKey);
  return url.toString();
}

export function buildFinnhubQuoteUrl(symbol: string, apiKey: string): string {
  const url = new URL(FINNHUB_ENDPOINT);
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("token", apiKey);
  return url.toString();
}

export interface FetchStockQuoteOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export type FetchAlphaVantageQuoteOptions = FetchStockQuoteOptions;

function mapQuoteHttpError(
  status: number,
  provider: StockQuoteProvider,
  symbol: string,
): QuoteLookupResult {
  const meta = STOCK_QUOTE_PROVIDERS[provider];
  if (status === 429) {
    return {
      ok: false,
      error: `${meta.label} rate limit reached (HTTP 429). Free tier allows ${meta.rateLimitSummary}. Wait a moment and try again.`,
      isRateLimit: true,
    };
  }
  if (provider === "finnhub" && status === 401) {
    return {
      ok: false,
      error:
        "Invalid Finnhub API key (HTTP 401). Check your key in Settings → Stock Quotes.",
    };
  }
  if (provider === "finnhub" && status === 403) {
    return {
      ok: false,
      error: `Finnhub does not allow access to "${symbol}" on your current plan (HTTP 403). Some non-US/TSX (.TO) tickers require a paid plan or Alpha Vantage.`,
    };
  }
  return {
    ok: false,
    error: `${meta.label} request failed (HTTP ${status}).`,
  };
}

async function parseQuoteHttpResponse(
  response: Response,
  provider: StockQuoteProvider,
  symbol: string,
  apiKey: string,
): Promise<QuoteLookupResult> {
  if (!response.ok) {
    return mapQuoteHttpError(response.status, provider, symbol);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      error: `Could not parse the quote response from ${STOCK_QUOTE_PROVIDERS[provider].label}.`,
    };
  }

  const parsed =
    provider === "finnhub"
      ? parseFinnhubQuoteResponse(payload, symbol)
      : parseAlphaVantageQuoteResponse(payload, symbol);
  if (!parsed.ok) {
    return {
      ...parsed,
      error: sanitizeQuoteErrorMessage(parsed.error, apiKey),
    };
  }
  return parsed;
}

function formatQuoteNetworkError(
  err: unknown,
  provider: StockQuoteProvider,
  apiKey: string,
  signal?: AbortSignal,
): QuoteLookupResult {
  if (signal?.aborted) {
    return { ok: false, error: "Price lookup cancelled." };
  }
  const label = STOCK_QUOTE_PROVIDERS[provider].label;
  const rawMessage =
    err instanceof Error && err.message
      ? err.message
      : `Unable to reach ${label}.`;
  const safeMessage = sanitizeQuoteErrorMessage(rawMessage, apiKey);
  return {
    ok: false,
    error: `Network error while contacting ${label}: ${safeMessage}`,
  };
}

function validateQuoteLookupRequest(
  rawSymbol: string,
  provider: StockQuoteProvider,
  rawApiKey: string,
  options: FetchStockQuoteOptions,
):
  | { ok: true; symbol: string; apiKey: string; fetchFn: typeof fetch }
  | { ok: false; result: QuoteLookupResult } {
  const apiKey = rawApiKey.trim();
  if (!apiKey) {
    return {
      ok: false,
      result: {
        ok: false,
        error: `Add your ${STOCK_QUOTE_PROVIDERS[provider].label} API key in Settings → Stock Quotes to look up prices.`,
      },
    };
  }

  const symbolCheck = validateTickerSymbol(rawSymbol);
  if (!symbolCheck.ok) {
    return { ok: false, result: { ok: false, error: symbolCheck.error } };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return {
      ok: false,
      result: {
        ok: false,
        error: "Network requests are not available in this environment.",
      },
    };
  }

  if (options.signal?.aborted) {
    return {
      ok: false,
      result: { ok: false, error: "Price lookup cancelled." },
    };
  }

  return { ok: true, symbol: symbolCheck.symbol, apiKey, fetchFn };
}

export async function fetchStockQuote(
  rawSymbol: string,
  provider: StockQuoteProvider,
  rawApiKey: string,
  options: FetchStockQuoteOptions = {},
): Promise<QuoteLookupResult> {
  const check = validateQuoteLookupRequest(
    rawSymbol,
    provider,
    rawApiKey,
    options,
  );
  if (!check.ok) {
    return check.result;
  }

  const requestUrl =
    provider === "finnhub"
      ? buildFinnhubQuoteUrl(check.symbol, check.apiKey)
      : buildAlphaVantageQuoteUrl(check.symbol, check.apiKey);

  try {
    const response = await check.fetchFn(requestUrl, {
      method: "GET",
      signal: options.signal,
      headers: { Accept: "application/json" },
    });
    return await parseQuoteHttpResponse(
      response,
      provider,
      check.symbol,
      check.apiKey,
    );
  } catch (err) {
    return formatQuoteNetworkError(err, provider, check.apiKey, options.signal);
  }
}

export async function fetchAlphaVantageQuote(
  rawSymbol: string,
  rawApiKey: string,
  options: FetchStockQuoteOptions = {},
): Promise<QuoteLookupResult> {
  return fetchStockQuote(rawSymbol, "alpha_vantage", rawApiKey, options);
}

export async function fetchFinnhubQuote(
  rawSymbol: string,
  rawApiKey: string,
  options: FetchStockQuoteOptions = {},
): Promise<QuoteLookupResult> {
  return fetchStockQuote(rawSymbol, "finnhub", rawApiKey, options);
}

export interface FetchStockQuotesOptions extends FetchStockQuoteOptions {
  delayMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
  onProgress?: (
    completed: number,
    total: number,
    currentSymbol: string,
  ) => void;
}

export type FetchAlphaVantageQuotesOptions = FetchStockQuotesOptions;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildMissingApiKeyBatchResult(
  securities: ReadonlyArray<SecurityQuoteTarget>,
  provider: StockQuoteProvider,
): SecurityQuoteBatchResult {
  const errorResult: QuoteLookupResult = {
    ok: false,
    error: `Add your ${STOCK_QUOTE_PROVIDERS[provider].label} API key in Settings → Stock Quotes to look up prices.`,
  };
  return {
    results: securities.map((sec) => ({
      id: sec.id,
      symbol: sec.symbol,
      result: errorResult,
    })),
    succeededCount: 0,
    failedCount: 0,
    skippedCount: securities.length,
    rateLimited: false,
    cancelled: false,
  };
}

function createEmptyBatchResult(): SecurityQuoteBatchResult {
  return {
    results: [],
    succeededCount: 0,
    failedCount: 0,
    skippedCount: 0,
    rateLimited: false,
    cancelled: false,
  };
}

function recordBatchItemResult(
  batch: SecurityQuoteBatchResult,
  sec: SecurityQuoteTarget,
  result: QuoteLookupResult,
  remainingAfter: number,
): boolean {
  batch.results.push({ id: sec.id, symbol: sec.symbol, result });
  if (result.ok) {
    batch.succeededCount += 1;
    return false;
  }
  batch.failedCount += 1;
  if (result.isRateLimit) {
    batch.rateLimited = true;
    batch.skippedCount = remainingAfter;
    return true;
  }
  return false;
}

export async function fetchStockQuotes(
  securities: ReadonlyArray<SecurityQuoteTarget>,
  provider: StockQuoteProvider,
  rawApiKey: string,
  options: FetchStockQuotesOptions = {},
): Promise<SecurityQuoteBatchResult> {
  const total = securities.length;
  if (total === 0) return createEmptyBatchResult();

  const apiKey = rawApiKey.trim();
  if (!apiKey) return buildMissingApiKeyBatchResult(securities, provider);

  const delayMs =
    options.delayMs ?? STOCK_QUOTE_PROVIDERS[provider].batchDelayMs;
  const sleep = options.sleepImpl ?? defaultSleep;
  const batch = createEmptyBatchResult();

  for (let i = 0; i < total; i += 1) {
    if (options.signal?.aborted) {
      batch.cancelled = true;
      batch.skippedCount = total - i;
      break;
    }

    const sec = securities[i];
    options.onProgress?.(i, total, sec.symbol);

    const result = await fetchStockQuote(sec.symbol, provider, apiKey, {
      fetchImpl: options.fetchImpl,
      signal: options.signal,
    });

    if (options.signal?.aborted) {
      batch.cancelled = true;
      batch.skippedCount = total - i;
      break;
    }

    const shouldStop = recordBatchItemResult(
      batch,
      sec,
      result,
      total - (i + 1),
    );
    if (shouldStop) break;

    if (i < total - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return batch;
}

export async function fetchAlphaVantageQuotes(
  securities: ReadonlyArray<SecurityQuoteTarget>,
  rawApiKey: string,
  options: FetchStockQuotesOptions = {},
): Promise<SecurityQuoteBatchResult> {
  return fetchStockQuotes(securities, "alpha_vantage", rawApiKey, options);
}

function formatPriceNoun(count: number): string {
  return count === 1 ? "price" : "prices";
}

function formatCancelledBatchSummary(batch: SecurityQuoteBatchResult): {
  title: string;
  tone: "warning" | "error";
} {
  const hasSuccess = batch.succeededCount > 0;
  const suffix = hasSuccess
    ? ` Updated ${batch.succeededCount} before cancelling.`
    : "";
  return {
    title: `Price refresh cancelled.${suffix}`,
    tone: hasSuccess ? "warning" : "error",
  };
}

function formatRateLimitBatchSummary(
  batch: SecurityQuoteBatchResult,
  provider: StockQuoteProvider,
): {
  title: string;
  tone: "warning" | "error";
} {
  const meta = STOCK_QUOTE_PROVIDERS[provider];
  const parts: string[] = [];
  if (batch.succeededCount > 0) parts.push(`updated ${batch.succeededCount}`);
  if (batch.skippedCount > 0) parts.push(`skipped ${batch.skippedCount}`);
  const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  return {
    title: `${meta.label} rate limit reached${detail}. Free tier allows ${meta.rateLimitSummary}.`,
    tone: batch.succeededCount > 0 ? "warning" : "error",
  };
}

export function formatBatchQuoteSummary(
  batch: SecurityQuoteBatchResult,
  provider: StockQuoteProvider = "alpha_vantage",
): {
  title: string;
  tone: "success" | "warning" | "error";
} {
  if (batch.cancelled) return formatCancelledBatchSummary(batch);
  if (batch.rateLimited) return formatRateLimitBatchSummary(batch, provider);

  const label = STOCK_QUOTE_PROVIDERS[provider].label;
  if (batch.succeededCount > 0 && batch.failedCount === 0) {
    return {
      title: `Updated ${batch.succeededCount} ${formatPriceNoun(batch.succeededCount)} from ${label}.`,
      tone: "success",
    };
  }

  if (batch.succeededCount > 0) {
    return {
      title: `Updated ${batch.succeededCount} ${formatPriceNoun(batch.succeededCount)}; ${batch.failedCount} failed.`,
      tone: "warning",
    };
  }

  const title =
    batch.failedCount > 0
      ? `Could not update ${formatPriceNoun(batch.failedCount)} from ${label}.`
      : "No stock or ETF prices were updated.";
  return { title, tone: "error" };
}
