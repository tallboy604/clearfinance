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
export const FINNHUB_SEARCH_ENDPOINT = "https://finnhub.io/api/v1/search";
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
      "Free tier allows 60 requests per minute and works well for US stocks and ETFs (like VOO or AAPL). Tickers ending in .TO automatically use Alpha Vantage for price lookups.",
    signupUrl: FINNHUB_SIGNUP_URL,
    placeholder: "Paste your Finnhub API key",
    batchDelayMs: FINNHUB_BATCH_DELAY_MS,
  },
  alpha_vantage: {
    id: "alpha_vantage",
    label: "Alpha Vantage",
    rateLimitSummary: "25 requests/day",
    rateLimitDetail:
      "Free tier allows 25 requests per day (1 request/second). Automatically used for TSX tickers ending in .TO (like XEQT.TO).",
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
  provider?: StockQuoteProvider;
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

export function isTsxTickerSymbol(raw: string): boolean {
  return normalizeTickerSymbol(raw).endsWith(".TO");
}

export function resolveQuoteProviderForSymbol(
  rawSymbol: string,
  config: StockQuoteDocConfig = {},
  storage?: Pick<Storage, "getItem"> | null,
): StockQuoteProvider {
  if (isTsxTickerSymbol(rawSymbol)) {
    return "alpha_vantage";
  }
  return resolveStockQuoteProvider(config, storage);
}

export function resolveQuoteConfigForSymbol(
  rawSymbol: string,
  config: StockQuoteDocConfig = {},
  storage?: Pick<Storage, "getItem"> | null,
): {
  provider: StockQuoteProvider;
  apiKey: string;
  meta: StockQuoteProviderMeta;
} {
  const provider = resolveQuoteProviderForSymbol(rawSymbol, config, storage);
  return {
    provider,
    apiKey: resolveProviderApiKey(provider, config, storage),
    meta: STOCK_QUOTE_PROVIDERS[provider],
  };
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

export interface FetchStockQuotesWithRoutingOptions
  extends FetchStockQuotesOptions {
  storage?: Pick<Storage, "getItem"> | null;
}

function getMissingKeyError(provider: StockQuoteProvider): QuoteLookupResult {
  return {
    ok: false,
    error: `Add your ${STOCK_QUOTE_PROVIDERS[provider].label} API key in Settings → Stock Quotes to look up prices.`,
  };
}

function getRateLimitSkippedError(
  provider: StockQuoteProvider,
): QuoteLookupResult {
  const meta = STOCK_QUOTE_PROVIDERS[provider];
  return {
    ok: false,
    error: `${meta.label} rate limit reached (${meta.rateLimitSummary}). Skipped.`,
    isRateLimit: true,
  };
}

function computeProviderDelayMs(
  provider: StockQuoteProvider,
  lastCallAt: number | undefined,
  delayOverride: number | undefined,
): number {
  if (lastCallAt === undefined) return 0;
  const targetDelay =
    delayOverride ?? STOCK_QUOTE_PROVIDERS[provider].batchDelayMs;
  if (targetDelay <= 0) return 0;
  const elapsed = Date.now() - lastCallAt;
  return Math.max(0, targetDelay - elapsed);
}

function getRoutedSkipResult(
  provider: StockQuoteProvider,
  apiKey: string,
  rateLimitedProviders: Set<StockQuoteProvider>,
): QuoteLookupResult | null {
  if (!apiKey) return getMissingKeyError(provider);
  if (rateLimitedProviders.has(provider)) {
    return getRateLimitSkippedError(provider);
  }
  return null;
}

function recordRoutedBatchResult(
  batch: SecurityQuoteBatchResult,
  sec: SecurityQuoteTarget,
  provider: StockQuoteProvider,
  result: QuoteLookupResult,
  rateLimitedProviders: Set<StockQuoteProvider>,
): void {
  batch.results.push({ id: sec.id, symbol: sec.symbol, provider, result });
  if (result.ok) {
    batch.succeededCount += 1;
    return;
  }
  batch.failedCount += 1;
  if (result.isRateLimit) {
    batch.rateLimited = true;
    rateLimitedProviders.add(provider);
  }
}

async function waitForProviderDelay(
  provider: StockQuoteProvider,
  lastCallByProvider: Map<StockQuoteProvider, number>,
  options: FetchStockQuotesWithRoutingOptions,
  sleep: (ms: number) => Promise<void>,
): Promise<boolean> {
  const waitMs = computeProviderDelayMs(
    provider,
    lastCallByProvider.get(provider),
    options.delayMs,
  );
  if (waitMs > 0) {
    await sleep(waitMs);
  }
  return Boolean(options.signal?.aborted);
}

export async function fetchStockQuotesWithRouting(
  securities: ReadonlyArray<SecurityQuoteTarget>,
  config: StockQuoteDocConfig = {},
  options: FetchStockQuotesWithRoutingOptions = {},
): Promise<SecurityQuoteBatchResult> {
  const total = securities.length;
  if (total === 0) return createEmptyBatchResult();

  const sleep = options.sleepImpl ?? defaultSleep;
  const batch = createEmptyBatchResult();
  const rateLimitedProviders = new Set<StockQuoteProvider>();
  const lastCallByProvider = new Map<StockQuoteProvider, number>();

  for (let i = 0; i < total; i += 1) {
    if (options.signal?.aborted) {
      batch.cancelled = true;
      batch.skippedCount += total - i;
      break;
    }

    const sec = securities[i];
    const resolved = resolveQuoteConfigForSymbol(
      sec.symbol,
      config,
      options.storage,
    );
    const skipResult = getRoutedSkipResult(
      resolved.provider,
      resolved.apiKey,
      rateLimitedProviders,
    );
    if (skipResult) {
      batch.results.push({
        id: sec.id,
        symbol: sec.symbol,
        provider: resolved.provider,
        result: skipResult,
      });
      batch.skippedCount += 1;
      continue;
    }

    const abortedAfterWait = await waitForProviderDelay(
      resolved.provider,
      lastCallByProvider,
      options,
      sleep,
    );
    if (abortedAfterWait) {
      batch.cancelled = true;
      batch.skippedCount += total - i;
      break;
    }

    options.onProgress?.(i, total, sec.symbol);
    const result = await fetchStockQuote(
      sec.symbol,
      resolved.provider,
      resolved.apiKey,
      { fetchImpl: options.fetchImpl, signal: options.signal },
    );
    lastCallByProvider.set(resolved.provider, Date.now());

    if (options.signal?.aborted) {
      batch.cancelled = true;
      batch.skippedCount += total - i;
      break;
    }

    recordRoutedBatchResult(
      batch,
      sec,
      resolved.provider,
      result,
      rateLimitedProviders,
    );
  }

  return batch;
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

function collectBatchProviders(
  batch: SecurityQuoteBatchResult,
  fallback: StockQuoteProvider,
): StockQuoteProvider[] {
  const seen = new Set<StockQuoteProvider>();
  for (const item of batch.results) {
    if (item.provider) seen.add(item.provider);
  }
  return seen.size > 0 ? Array.from(seen) : [fallback];
}

function formatProviderLabels(providers: StockQuoteProvider[]): string {
  return providers.map((p) => STOCK_QUOTE_PROVIDERS[p].label).join(" & ");
}

function formatRateLimitBatchSummary(
  batch: SecurityQuoteBatchResult,
  fallbackProvider: StockQuoteProvider,
): {
  title: string;
  tone: "warning" | "error";
} {
  const rateLimitedProviders = Array.from(
    new Set(
      batch.results
        .filter((item) => !item.result.ok && item.result.isRateLimit)
        .map((item) => item.provider ?? fallbackProvider),
    ),
  );
  const providers =
    rateLimitedProviders.length > 0 ? rateLimitedProviders : [fallbackProvider];
  const label = formatProviderLabels(providers);
  const limitDetail =
    providers.length === 1
      ? ` Free tier allows ${STOCK_QUOTE_PROVIDERS[providers[0]].rateLimitSummary}.`
      : "";
  const parts: string[] = [];
  if (batch.succeededCount > 0) parts.push(`updated ${batch.succeededCount}`);
  if (batch.skippedCount > 0) parts.push(`skipped ${batch.skippedCount}`);
  const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  return {
    title: `${label} rate limit reached${detail}.${limitDetail}`,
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

  const label = formatProviderLabels(collectBatchProviders(batch, provider));
  if (batch.succeededCount > 0 && batch.failedCount === 0) {
    if (batch.skippedCount > 0) {
      return {
        title: `Updated ${batch.succeededCount} ${formatPriceNoun(batch.succeededCount)} from ${label}; ${batch.skippedCount} skipped.`,
        tone: "warning",
      };
    }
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

export type SecurityNameLookupResult =
  | { ok: true; symbol: string; name: string; provider: StockQuoteProvider }
  | {
      ok: false;
      error: string;
      isRateLimit?: boolean;
      missingKey?: boolean;
    };

export function buildFinnhubSearchUrl(symbol: string, apiKey: string): string {
  const url = new URL(FINNHUB_SEARCH_ENDPOINT);
  url.searchParams.set("q", symbol);
  url.searchParams.set("token", apiKey);
  return url.toString();
}

export function buildAlphaVantageSearchUrl(
  symbol: string,
  apiKey: string,
): string {
  const url = new URL(ALPHA_VANTAGE_ENDPOINT);
  url.searchParams.set("function", "SYMBOL_SEARCH");
  url.searchParams.set("keywords", symbol);
  url.searchParams.set("apikey", apiKey);
  return url.toString();
}

function matchesFinnhubSymbol(
  item: Record<string, unknown>,
  normalizedSymbol: string,
): boolean {
  const sym =
    typeof item.symbol === "string" ? normalizeTickerSymbol(item.symbol) : "";
  if (sym === normalizedSymbol) return true;
  const displaySym =
    typeof item.displaySymbol === "string"
      ? normalizeTickerSymbol(item.displaySymbol)
      : "";
  return displaySym === normalizedSymbol;
}

function pickBestFinnhubSearchMatch(
  items: unknown[],
  normalizedSymbol: string,
): string | null {
  let fallback: string | null = null;
  for (const item of items) {
    if (!isPlainRecord(item)) continue;
    const desc =
      typeof item.description === "string" ? item.description.trim() : "";
    if (!desc) continue;
    if (matchesFinnhubSymbol(item, normalizedSymbol)) return desc;
    if (!fallback) fallback = desc;
  }
  return fallback;
}

export function parseFinnhubNameSearchResponse(
  payload: unknown,
  requestedSymbol: string,
): SecurityNameLookupResult {
  const normalizedSymbol = normalizeTickerSymbol(requestedSymbol);
  if (!isPlainRecord(payload)) {
    return {
      ok: false,
      error: "Received an unexpected search response format from Finnhub.",
    };
  }
  if (typeof payload.error === "string" && payload.error.trim()) {
    const isRateLimit = payload.error.toLowerCase().includes("limit");
    return {
      ok: false,
      error: isRateLimit
        ? "Finnhub rate limit reached. Wait a moment and try again."
        : `Finnhub could not search for "${normalizedSymbol}".`,
      ...(isRateLimit ? { isRateLimit: true } : {}),
    };
  }
  const results = Array.isArray(payload.result) ? payload.result : [];
  const name = pickBestFinnhubSearchMatch(results, normalizedSymbol);
  if (!name) {
    return {
      ok: false,
      error: `No name match found on Finnhub for "${normalizedSymbol}".`,
    };
  }
  return { ok: true, symbol: normalizedSymbol, name, provider: "finnhub" };
}

function pickBestAlphaVantageSearchMatch(
  items: unknown[],
  normalizedSymbol: string,
): string | null {
  let fallback: string | null = null;
  for (const item of items) {
    if (!isPlainRecord(item)) continue;
    const rawName = item["2. name"];
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!name) continue;
    const rawSym = item["1. symbol"];
    const sym = typeof rawSym === "string" ? normalizeTickerSymbol(rawSym) : "";
    if (sym === normalizedSymbol) return name;
    if (!fallback) fallback = name;
  }
  return fallback;
}

export function parseAlphaVantageNameSearchResponse(
  payload: unknown,
  requestedSymbol: string,
): SecurityNameLookupResult {
  const normalizedSymbol = normalizeTickerSymbol(requestedSymbol);
  if (!isPlainRecord(payload)) {
    return {
      ok: false,
      error:
        "Received an unexpected search response format from Alpha Vantage.",
    };
  }
  const rateLimitError = extractAlphaVantageRateLimitMessage(payload);
  if (rateLimitError) {
    return { ok: false, error: rateLimitError, isRateLimit: true };
  }
  const matches = Array.isArray(payload.bestMatches) ? payload.bestMatches : [];
  const name = pickBestAlphaVantageSearchMatch(matches, normalizedSymbol);
  if (!name) {
    return {
      ok: false,
      error: `No name match found on Alpha Vantage for "${normalizedSymbol}".`,
    };
  }
  return {
    ok: true,
    symbol: normalizedSymbol,
    name,
    provider: "alpha_vantage",
  };
}

async function fetchSingleProviderSecurityName(
  symbol: string,
  provider: StockQuoteProvider,
  apiKey: string,
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<SecurityNameLookupResult> {
  const url =
    provider === "finnhub"
      ? buildFinnhubSearchUrl(symbol, apiKey)
      : buildAlphaVantageSearchUrl(symbol, apiKey);
  try {
    const response = await fetchFn(url, {
      method: "GET",
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      const mapped = mapQuoteHttpError(response.status, provider, symbol);
      return {
        ok: false,
        error: mapped.ok ? "Lookup failed." : mapped.error,
        ...(!mapped.ok && mapped.isRateLimit ? { isRateLimit: true } : {}),
      };
    }
    const payload: unknown = await response.json();
    const parsed =
      provider === "finnhub"
        ? parseFinnhubNameSearchResponse(payload, symbol)
        : parseAlphaVantageNameSearchResponse(payload, symbol);
    if (!parsed.ok) {
      return {
        ...parsed,
        error: sanitizeQuoteErrorMessage(parsed.error, apiKey),
      };
    }
    return parsed;
  } catch (err) {
    const netErr = formatQuoteNetworkError(err, provider, apiKey, signal);
    return {
      ok: false,
      error: netErr.ok ? "Network error." : netErr.error,
    };
  }
}

export async function fetchSecurityNameWithPriority(
  rawSymbol: string,
  config: StockQuoteDocConfig = {},
  options: FetchStockQuoteOptions = {},
  storage?: Pick<Storage, "getItem"> | null,
): Promise<SecurityNameLookupResult> {
  const symbolCheck = validateTickerSymbol(rawSymbol);
  if (!symbolCheck.ok) {
    return { ok: false, error: symbolCheck.error };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return {
      ok: false,
      error: "Network requests are not available in this environment.",
    };
  }

  if (options.signal?.aborted) {
    return { ok: false, error: "Name lookup cancelled." };
  }

  const finnhubKey = resolveFinnhubApiKey(config.finnhubApiKey, storage);
  const avKey = resolveAlphaVantageApiKey(config.alphaVantageApiKey, storage);
  const candidates: Array<{ provider: StockQuoteProvider; apiKey: string }> =
    [];
  if (finnhubKey) candidates.push({ provider: "finnhub", apiKey: finnhubKey });
  if (avKey) candidates.push({ provider: "alpha_vantage", apiKey: avKey });

  if (candidates.length === 0) {
    return {
      ok: false,
      missingKey: true,
      error:
        "Add a Finnhub or Alpha Vantage API key in Settings → Stock Quotes to look up names.",
    };
  }

  let lastError: SecurityNameLookupResult = {
    ok: false,
    error: `Could not find a name for "${symbolCheck.symbol}".`,
  };
  for (const candidate of candidates) {
    if (options.signal?.aborted) {
      return { ok: false, error: "Name lookup cancelled." };
    }
    const result = await fetchSingleProviderSecurityName(
      symbolCheck.symbol,
      candidate.provider,
      candidate.apiKey,
      fetchFn,
      options.signal,
    );
    if (result.ok) return result;
    lastError = result;
  }

  return lastError;
}
