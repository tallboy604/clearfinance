import { describe, expect, it, vi } from "vitest";
import {
  ALPHA_VANTAGE_API_KEY_STORAGE_KEY,
  buildAlphaVantageQuoteUrl,
  buildAlphaVantageSearchUrl,
  buildFinnhubQuoteUrl,
  buildFinnhubSearchUrl,
  FINNHUB_API_KEY_STORAGE_KEY,
  fetchAlphaVantageQuote,
  fetchAlphaVantageQuotes,
  fetchFinnhubQuote,
  fetchSecurityNameWithPriority,
  fetchStockQuotes,
  fetchStockQuotesWithRouting,
  formatBatchQuoteSummary,
  getStoredAlphaVantageApiKey,
  getStoredFinnhubApiKey,
  hasStoredAlphaVantageApiKey,
  isTsxTickerSymbol,
  normalizeTickerSymbol,
  parseAlphaVantageNameSearchResponse,
  parseAlphaVantageQuoteResponse,
  parseFinnhubNameSearchResponse,
  parseFinnhubQuoteResponse,
  resolveActiveQuoteConfig,
  resolveAlphaVantageApiKey,
  resolveFinnhubApiKey,
  resolveQuoteConfigForSymbol,
  resolveQuoteProviderForSymbol,
  resolveStockQuoteProvider,
  type SecurityQuoteBatchResult,
  STOCK_QUOTE_PROVIDER_STORAGE_KEY,
  sanitizeQuoteErrorMessage,
  setStoredAlphaVantageApiKey,
  setStoredFinnhubApiKey,
  setStoredStockQuoteProvider,
  validateTickerSymbol,
} from "../stockQuotes";

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Alpha Vantage API key storage", () => {
  it("returns an empty string when no API key is stored", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const result = getStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe("");
  });

  it("returns the trimmed stored API key", () => {
    // Arrange
    const storage = createMemoryStorage({
      [ALPHA_VANTAGE_API_KEY_STORAGE_KEY]: "  demo-key-123  ",
    });

    // Act
    const result = getStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe("demo-key-123");
  });

  it("returns an empty string when storage is null", () => {
    // Arrange
    const storage = null;

    // Act
    const result = getStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe("");
  });

  it("returns an empty string when storage getItem throws", () => {
    // Arrange
    const storage = {
      getItem: () => {
        throw new Error("Storage blocked");
      },
    };

    // Act
    const result = getStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe("");
  });

  it("persists a trimmed API key in storage", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const saved = setStoredAlphaVantageApiKey("  my-av-key  ", storage);

    // Assert
    expect(saved).toBe("my-av-key");
    expect(storage.getItem(ALPHA_VANTAGE_API_KEY_STORAGE_KEY)).toBe(
      "my-av-key",
    );
  });

  it("removes the stored key when saving a whitespace-only string", () => {
    // Arrange
    const storage = createMemoryStorage({
      [ALPHA_VANTAGE_API_KEY_STORAGE_KEY]: "existing-key",
    });

    // Act
    const saved = setStoredAlphaVantageApiKey("   ", storage);

    // Assert
    expect(saved).toBe("");
    expect(storage.getItem(ALPHA_VANTAGE_API_KEY_STORAGE_KEY)).toBeNull();
  });

  it("reports true when a non-empty API key is stored", () => {
    // Arrange
    const storage = createMemoryStorage({
      [ALPHA_VANTAGE_API_KEY_STORAGE_KEY]: "abc123",
    });

    // Act
    const result = hasStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe(true);
  });

  it("reports false when no API key is stored", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const result = hasStoredAlphaVantageApiKey(storage);

    // Assert
    expect(result).toBe(false);
  });

  it("does not throw when storage setItem throws", () => {
    // Arrange
    const storage = {
      setItem: () => {
        throw new Error("Quota exceeded");
      },
      removeItem: () => {
        throw new Error("Quota exceeded");
      },
    };

    // Act
    const result = setStoredAlphaVantageApiKey("my-key", storage);

    // Assert
    expect(result).toBe("my-key");
  });

  it("prefers the trimmed API key from the document over localStorage", () => {
    // Arrange
    const storage = createMemoryStorage({
      [ALPHA_VANTAGE_API_KEY_STORAGE_KEY]: "browser-key",
    });

    // Act
    const result = resolveAlphaVantageApiKey("  doc-key  ", storage);

    // Assert
    expect(result).toBe("doc-key");
  });

  it("falls back to localStorage when the document API key is empty", () => {
    // Arrange
    const storage = createMemoryStorage({
      [ALPHA_VANTAGE_API_KEY_STORAGE_KEY]: "browser-key",
    });

    // Act
    const result = resolveAlphaVantageApiKey("   ", storage);

    // Assert
    expect(result).toBe("browser-key");
  });

  it("returns an empty string when neither document nor localStorage has a key", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const result = resolveAlphaVantageApiKey(undefined, storage);

    // Assert
    expect(result).toBe("");
  });
});

describe("normalizeTickerSymbol and validateTickerSymbol", () => {
  it("uppercases and removes whitespace from a ticker symbol", () => {
    // Arrange
    const raw = "  xeqt .to  ";

    // Act
    const result = normalizeTickerSymbol(raw);

    // Assert
    expect(result).toBe("XEQT.TO");
  });

  it("accepts a TSX ticker symbol with an exchange suffix", () => {
    // Arrange
    const raw = "xeqt.to";

    // Act
    const result = validateTickerSymbol(raw);

    // Assert
    expect(result).toEqual({ ok: true, symbol: "XEQT.TO" });
  });

  it("accepts a ticker symbol with a hyphen or caret", () => {
    // Arrange
    const raw = "^gspc";

    // Act
    const result = validateTickerSymbol(raw);

    // Assert
    expect(result).toEqual({ ok: true, symbol: "^GSPC" });
  });

  it("rejects an empty ticker symbol", () => {
    // Arrange
    const raw = "   ";

    // Act
    const result = validateTickerSymbol(raw);

    // Assert
    expect(result.ok).toBe(false);
  });

  it("rejects a ticker symbol containing unsupported characters", () => {
    // Arrange
    const raw = "VOO&apikey=evil";

    // Act
    const result = validateTickerSymbol(raw);

    // Assert
    expect(result.ok).toBe(false);
  });

  it("rejects a ticker symbol longer than 20 characters", () => {
    // Arrange
    const raw = "A".repeat(21);

    // Act
    const result = validateTickerSymbol(raw);

    // Assert
    expect(result.ok).toBe(false);
  });
});

describe("sanitizeQuoteErrorMessage", () => {
  it("redacts every occurrence of the API key from an error message", () => {
    // Arrange
    const message = "Failed GET ?apikey=SECRET99&retry=SECRET99";

    // Act
    const result = sanitizeQuoteErrorMessage(message, "SECRET99");

    // Assert
    expect(result).toBe("Failed GET ?apikey=[redacted]&retry=[redacted]");
  });

  it("leaves the message unchanged when the API key is empty", () => {
    // Arrange
    const message = "Network unavailable";

    // Act
    const result = sanitizeQuoteErrorMessage(message, "   ");

    // Assert
    expect(result).toBe("Network unavailable");
  });
});

describe("buildAlphaVantageQuoteUrl", () => {
  it("encodes symbol and apikey query parameters safely", () => {
    // Arrange
    const symbol = "BRK.B";
    const apiKey = "KEY+123&x=1";

    // Act
    const url = new URL(buildAlphaVantageQuoteUrl(symbol, apiKey));

    // Assert
    expect(url.origin).toBe("https://www.alphavantage.co");
    expect(url.pathname).toBe("/query");
    expect(url.searchParams.get("function")).toBe("GLOBAL_QUOTE");
    expect(url.searchParams.get("symbol")).toBe("BRK.B");
    expect(url.searchParams.get("apikey")).toBe("KEY+123&x=1");
  });
});

describe("parseAlphaVantageQuoteResponse", () => {
  it("parses a valid Global Quote payload into price and trading date", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "XEQT.TO",
        "05. price": "32.4567",
        "07. latest trading day": "2026-12-31",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "xeqt.to");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "XEQT.TO",
        price: 32.4567,
        asOfDate: "2026-12-31",
      },
    });
  });

  it("rounds prices to at most six decimal places", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "VOO",
        "05. price": "512.12345678",
        "07. latest trading day": "2026-12-30",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "VOO");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "VOO",
        price: 512.123457,
        asOfDate: "2026-12-30",
      },
    });
  });

  it("returns null asOfDate when latest trading day is missing or invalid", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "VOO",
        "05. price": "400.00",
        "07. latest trading day": "not-a-date",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "VOO");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "VOO",
        price: 400,
        asOfDate: null,
      },
    });
  });

  it("falls back to requested symbol when response omits 01. symbol", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "05. price": "99.5",
        "07. latest trading day": "2026-12-31",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "veqt.to");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "VEQT.TO",
        price: 99.5,
        asOfDate: "2026-12-31",
      },
    });
  });

  it("flags a Note response as a rate limit error", () => {
    // Arrange
    const payload = {
      Note: "Thank you for using Alpha Vantage! Our standard API rate limit is 1 request per second.",
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
    }
  });

  it("flags an Information response as a rate limit error", () => {
    // Arrange
    const payload = {
      Information:
        "We have detected your API key and our standard API rate limit is 25 requests per day.",
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
    }
  });

  it("returns an error when payload contains Error Message", () => {
    // Arrange
    const payload = {
      "Error Message": "Invalid API call.",
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "BADTICKER");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBeUndefined();
      expect(result.error).toContain("BADTICKER");
    }
  });

  it("returns an error when Global Quote is an empty object", () => {
    // Arrange
    const payload = { "Global Quote": {} };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "NOPE");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("NOPE");
    }
  });

  it("rejects a zero price", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "XEQT.TO",
        "05. price": "0.0000",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
  });

  it("rejects a negative price", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "XEQT.TO",
        "05. price": "-12.50",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
  });

  it("rejects a non-numeric price string", () => {
    // Arrange
    const payload = {
      "Global Quote": {
        "01. symbol": "XEQT.TO",
        "05. price": "N/A",
      },
    };

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
  });

  it("rejects a non-object payload", () => {
    // Arrange
    const payload = null;

    // Act
    const result = parseAlphaVantageQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
  });
});

describe("fetchAlphaVantageQuote", () => {
  it("fails immediately without calling fetch when API key is missing", async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>();

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", "   ", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fails immediately without calling fetch when ticker symbol is invalid", async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>();

    // Act
    const result = await fetchAlphaVantageQuote("BAD!SYM", "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns the parsed quote on a successful HTTP response", async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      createJsonResponse({
        "Global Quote": {
          "01. symbol": "XEQT.TO",
          "05. price": "33.1200",
          "07. latest trading day": "2026-12-31",
        },
      }),
    );

    // Act
    const result = await fetchAlphaVantageQuote("xeqt.to", "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "XEQT.TO",
        price: 33.12,
        asOfDate: "2026-12-31",
      },
    });
  });

  it("flags HTTP 429 responses as rate limit errors", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Too Many Requests", { status: 429 }));

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
    }
  });

  it("returns an error for non-429 HTTP error statuses", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Server Error", { status: 503 }));

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("503");
    }
  });

  it("returns an error when the response body is invalid JSON", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("<html>bad</html>", { status: 200 }));

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
  });

  it("redacts the API key when fetch throws an error containing the URL", async () => {
    // Arrange
    const apiKey = "SUPERSECRETKEY42";
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValue(
        new Error(
          `Failed to fetch https://www.alphavantage.co/query?apikey=${apiKey}`,
        ),
      );

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", apiKey, {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).not.toContain(apiKey);
      expect(result.error).toContain("[redacted]");
    }
  });

  it("returns a cancelled error when signal is already aborted", async () => {
    // Arrange
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn<typeof fetch>();

    // Act
    const result = await fetchAlphaVantageQuote("XEQT.TO", "secret-key", {
      fetchImpl,
      signal: controller.signal,
    });

    // Assert
    expect(result.ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    if (!result.ok) {
      expect(result.error.toLowerCase()).toContain("cancel");
    }
  });
});

describe("fetchAlphaVantageQuotes", () => {
  it("fetches securities sequentially with a delay between calls", async () => {
    // Arrange
    const sleepImpl = vi
      .fn<(ms: number) => Promise<void>>()
      .mockResolvedValue();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          "Global Quote": {
            "01. symbol": "XEQT.TO",
            "05. price": "32.5",
            "07. latest trading day": "2026-12-31",
          },
        }),
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          "Global Quote": {
            "01. symbol": "VOO",
            "05. price": "510.25",
            "07. latest trading day": "2026-12-31",
          },
        }),
      );
    const targets = [
      { id: "sec-1", symbol: "XEQT.TO" },
      { id: "sec-2", symbol: "VOO" },
    ];

    // Act
    const batch = await fetchAlphaVantageQuotes(targets, "secret-key", {
      fetchImpl,
      delayMs: 1100,
      sleepImpl,
    });

    // Assert
    expect(batch.succeededCount).toBe(2);
    expect(batch.failedCount).toBe(0);
    expect(batch.skippedCount).toBe(0);
    expect(batch.rateLimited).toBe(false);
    expect(sleepImpl).toHaveBeenCalledTimes(1);
    expect(sleepImpl).toHaveBeenCalledWith(1100);
  });

  it("stops early and marks remaining tickers skipped on rate limit", async () => {
    // Arrange
    const sleepImpl = vi
      .fn<(ms: number) => Promise<void>>()
      .mockResolvedValue();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          "Global Quote": {
            "01. symbol": "XEQT.TO",
            "05. price": "32.5",
            "07. latest trading day": "2026-12-31",
          },
        }),
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          Information: "Rate limit exceeded (25 requests/day).",
        }),
      );
    const targets = [
      { id: "sec-1", symbol: "XEQT.TO" },
      { id: "sec-2", symbol: "VOO" },
      { id: "sec-3", symbol: "VFV.TO" },
    ];

    // Act
    const batch = await fetchAlphaVantageQuotes(targets, "secret-key", {
      fetchImpl,
      delayMs: 0,
      sleepImpl,
    });

    // Assert
    expect(batch.succeededCount).toBe(1);
    expect(batch.failedCount).toBe(1);
    expect(batch.skippedCount).toBe(1);
    expect(batch.rateLimited).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("skips all targets without calling fetch when API key is missing", async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>();
    const targets = [
      { id: "sec-1", symbol: "XEQT.TO" },
      { id: "sec-2", symbol: "VOO" },
    ];

    // Act
    const batch = await fetchAlphaVantageQuotes(targets, "", { fetchImpl });

    // Assert
    expect(batch.succeededCount).toBe(0);
    expect(batch.failedCount).toBe(0);
    expect(batch.skippedCount).toBe(2);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns empty counts when given no targets", async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>();

    // Act
    const batch = await fetchAlphaVantageQuotes([], "secret-key", {
      fetchImpl,
    });

    // Assert
    expect(batch).toEqual({
      results: [],
      succeededCount: 0,
      failedCount: 0,
      skippedCount: 0,
      rateLimited: false,
      cancelled: false,
    });
  });

  it("stops and records cancelled status when aborted mid-batch", async () => {
    // Arrange
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => {
      controller.abort();
      return createJsonResponse({
        "Global Quote": {
          "01. symbol": "XEQT.TO",
          "05. price": "32.5",
        },
      });
    });
    const targets = [
      { id: "sec-1", symbol: "XEQT.TO" },
      { id: "sec-2", symbol: "VOO" },
    ];

    // Act
    const batch = await fetchAlphaVantageQuotes(targets, "secret-key", {
      fetchImpl,
      signal: controller.signal,
      delayMs: 0,
    });

    // Assert
    expect(batch.cancelled).toBe(true);
    expect(batch.skippedCount).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("formatBatchQuoteSummary", () => {
  it("returns a success tone when every quote succeeded", () => {
    // Arrange
    const batch: SecurityQuoteBatchResult = {
      results: [],
      succeededCount: 3,
      failedCount: 0,
      skippedCount: 0,
      rateLimited: false,
      cancelled: false,
    };

    // Act
    const summary = formatBatchQuoteSummary(batch);

    // Assert
    expect(summary.tone).toBe("success");
    expect(summary.title).toContain("3 prices");
  });

  it("returns a warning tone when some quotes succeeded and some failed", () => {
    // Arrange
    const batch: SecurityQuoteBatchResult = {
      results: [],
      succeededCount: 2,
      failedCount: 1,
      skippedCount: 0,
      rateLimited: false,
      cancelled: false,
    };

    // Act
    const summary = formatBatchQuoteSummary(batch);

    // Assert
    expect(summary.tone).toBe("warning");
    expect(summary.title).toContain("2 prices");
    expect(summary.title).toContain("1 failed");
  });

  it("returns a warning tone when rate limited after updating at least one quote", () => {
    // Arrange
    const batch: SecurityQuoteBatchResult = {
      results: [],
      succeededCount: 1,
      failedCount: 1,
      skippedCount: 2,
      rateLimited: true,
      cancelled: false,
    };

    // Act
    const summary = formatBatchQuoteSummary(batch);

    // Assert
    expect(summary.tone).toBe("warning");
    expect(summary.title).toContain("rate limit");
    expect(summary.title).toContain("skipped 2");
  });

  it("returns an error tone when rate limited with zero updates", () => {
    // Arrange
    const batch: SecurityQuoteBatchResult = {
      results: [],
      succeededCount: 0,
      failedCount: 1,
      skippedCount: 1,
      rateLimited: true,
      cancelled: false,
    };

    // Act
    const summary = formatBatchQuoteSummary(batch);

    // Assert
    expect(summary.tone).toBe("error");
    expect(summary.title).toContain("rate limit");
  });

  it("mentions Finnhub and 60 requests/minute when rate limited on Finnhub", () => {
    // Arrange
    const batch: SecurityQuoteBatchResult = {
      results: [],
      succeededCount: 2,
      failedCount: 1,
      skippedCount: 1,
      rateLimited: true,
      cancelled: false,
    };

    // Act
    const summary = formatBatchQuoteSummary(batch, "finnhub");

    // Assert
    expect(summary.tone).toBe("warning");
    expect(summary.title).toContain("Finnhub");
    expect(summary.title).toContain("60 requests/minute");
  });
});

describe("Finnhub API key and provider selection", () => {
  it("stores and reads a trimmed Finnhub API key", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    setStoredFinnhubApiKey("  fh-key-123  ", storage);
    const result = getStoredFinnhubApiKey(storage);

    // Assert
    expect(result).toBe("fh-key-123");
    expect(storage.getItem(FINNHUB_API_KEY_STORAGE_KEY)).toBe("fh-key-123");
  });

  it("prefers the Finnhub key from the document over localStorage", () => {
    // Arrange
    const storage = createMemoryStorage({
      [FINNHUB_API_KEY_STORAGE_KEY]: "browser-fh-key",
    });

    // Act
    const result = resolveFinnhubApiKey("  doc-fh-key  ", storage);

    // Assert
    expect(result).toBe("doc-fh-key");
  });

  it("uses the explicit provider from the document before localStorage", () => {
    // Arrange
    const storage = createMemoryStorage({
      [STOCK_QUOTE_PROVIDER_STORAGE_KEY]: "alpha_vantage",
    });

    // Act
    const result = resolveStockQuoteProvider({ provider: "finnhub" }, storage);

    // Assert
    expect(result).toBe("finnhub");
  });

  it("persists and reads the selected provider from localStorage", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    setStoredStockQuoteProvider("alpha_vantage", storage);
    const result = resolveStockQuoteProvider({}, storage);

    // Assert
    expect(result).toBe("alpha_vantage");
  });

  it("defaults to Alpha Vantage when only an Alpha Vantage key is configured", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const result = resolveStockQuoteProvider(
      { alphaVantageApiKey: "av-only-key" },
      storage,
    );

    // Assert
    expect(result).toBe("alpha_vantage");
  });

  it("defaults to Finnhub when neither key nor provider is configured", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const result = resolveStockQuoteProvider({}, storage);

    // Assert
    expect(result).toBe("finnhub");
  });

  it("resolves active quote config matching the chosen provider", () => {
    // Arrange
    const storage = createMemoryStorage();

    // Act
    const config = resolveActiveQuoteConfig(
      {
        provider: "finnhub",
        alphaVantageApiKey: "av-key",
        finnhubApiKey: "fh-key",
      },
      storage,
    );

    // Assert
    expect(config.provider).toBe("finnhub");
    expect(config.apiKey).toBe("fh-key");
    expect(config.meta.label).toBe("Finnhub");
  });
});

describe("buildFinnhubQuoteUrl", () => {
  it("encodes symbol and token query parameters safely", () => {
    // Arrange
    const symbol = "BRK.B";
    const apiKey = "FH+KEY&x=1";

    // Act
    const url = new URL(buildFinnhubQuoteUrl(symbol, apiKey));

    // Assert
    expect(url.origin).toBe("https://finnhub.io");
    expect(url.pathname).toBe("/api/v1/quote");
    expect(url.searchParams.get("symbol")).toBe("BRK.B");
    expect(url.searchParams.get("token")).toBe("FH+KEY&x=1");
  });
});

describe("parseFinnhubQuoteResponse", () => {
  it("parses a valid Finnhub quote response with Unix timestamp date", () => {
    // Arrange
    const payload = {
      c: 512.3456789,
      d: 1.5,
      dp: 0.29,
      h: 514,
      l: 510,
      o: 511,
      pc: 510.84,
      t: 1798675200,
    };

    // Act
    const result = parseFinnhubQuoteResponse(payload, "voo");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "VOO",
        price: 512.345679,
        asOfDate: "2026-12-31",
      },
    });
  });

  it("returns null asOfDate when Unix timestamp is zero or missing", () => {
    // Arrange
    const payload = { c: 123.45, t: 0 };

    // Act
    const result = parseFinnhubQuoteResponse(payload, "AAPL");

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "AAPL",
        price: 123.45,
        asOfDate: null,
      },
    });
  });

  it("returns an error when Finnhub returns a zero current price", () => {
    // Arrange
    const payload = { c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 };

    // Act
    const result = parseFinnhubQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("XEQT.TO");
    }
  });

  it("flags a Finnhub error mentioning limit as a rate limit error", () => {
    // Arrange
    const payload = { error: "API limit reached. Please try again later." };

    // Act
    const result = parseFinnhubQuoteResponse(payload, "VOO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
    }
  });

  it("returns a non-rate-limit error for other Finnhub error payloads", () => {
    // Arrange
    const payload = { error: "You don't have access to this resource." };

    // Act
    const result = parseFinnhubQuoteResponse(payload, "XEQT.TO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBeUndefined();
      expect(result.error).toContain("XEQT.TO");
    }
  });

  it("rejects non-object Finnhub payloads", () => {
    // Arrange
    const payload = "bad-response";

    // Act
    const result = parseFinnhubQuoteResponse(payload, "VOO");

    // Assert
    expect(result.ok).toBe(false);
  });
});

describe("fetchFinnhubQuote and fetchStockQuotes", () => {
  it("returns a parsed Finnhub quote on a successful response", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createJsonResponse({ c: 225.75, t: 1798675200 }));

    // Act
    const result = await fetchFinnhubQuote("aapl", "fh-secret", { fetchImpl });

    // Assert
    expect(result).toEqual({
      ok: true,
      quote: {
        symbol: "AAPL",
        price: 225.75,
        asOfDate: "2026-12-31",
      },
    });
  });

  it("returns a helpful error for Finnhub HTTP 401 unauthorized responses", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Unauthorized", { status: 401 }));

    // Act
    const result = await fetchFinnhubQuote("AAPL", "bad-key", { fetchImpl });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("401");
    }
  });

  it("returns a helpful error for Finnhub HTTP 403 restricted ticker responses", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Forbidden", { status: 403 }));

    // Act
    const result = await fetchFinnhubQuote("XEQT.TO", "fh-secret", {
      fetchImpl,
    });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("403");
      expect(result.error).toContain("XEQT.TO");
    }
  });

  it("flags Finnhub HTTP 429 responses as rate limit errors", async () => {
    // Arrange
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Too Many Requests", { status: 429 }));

    // Act
    const result = await fetchFinnhubQuote("AAPL", "fh-secret", { fetchImpl });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
      expect(result.error).toContain("60 requests/minute");
    }
  });

  it("redacts the Finnhub token when fetch throws an error containing the URL", async () => {
    // Arrange
    const apiKey = "FHSECRETTOKEN99";
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValue(
        new Error(`Failed https://finnhub.io/api/v1/quote?token=${apiKey}`),
      );

    // Act
    const result = await fetchFinnhubQuote("VOO", apiKey, { fetchImpl });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).not.toContain(apiKey);
      expect(result.error).toContain("[redacted]");
    }
  });

  it("uses the Finnhub batch delay when fetching multiple quotes via Finnhub", async () => {
    // Arrange
    const sleepImpl = vi
      .fn<(ms: number) => Promise<void>>()
      .mockResolvedValue();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ c: 500, t: 1798675200 }))
      .mockResolvedValueOnce(createJsonResponse({ c: 225, t: 1798675200 }));
    const targets = [
      { id: "sec-1", symbol: "VOO" },
      { id: "sec-2", symbol: "AAPL" },
    ];

    // Act
    const batch = await fetchStockQuotes(targets, "finnhub", "fh-secret", {
      fetchImpl,
      sleepImpl,
    });

    // Assert
    expect(batch.succeededCount).toBe(2);
    expect(sleepImpl).toHaveBeenCalledTimes(1);
    expect(sleepImpl).toHaveBeenCalledWith(250);
  });
});

describe("buildFinnhubSearchUrl and buildAlphaVantageSearchUrl", () => {
  it("encodes query and token parameters for Finnhub symbol search", () => {
    // Arrange
    const symbol = "XEQT.TO";
    const apiKey = "fh-key+1";

    // Act
    const url = new URL(buildFinnhubSearchUrl(symbol, apiKey));

    // Assert
    expect(url.origin).toBe("https://finnhub.io");
    expect(url.pathname).toBe("/api/v1/search");
    expect(url.searchParams.get("q")).toBe("XEQT.TO");
    expect(url.searchParams.get("token")).toBe("fh-key+1");
  });

  it("encodes keywords and apikey parameters for Alpha Vantage symbol search", () => {
    // Arrange
    const symbol = "XEQT.TO";
    const apiKey = "av-key+2";

    // Act
    const url = new URL(buildAlphaVantageSearchUrl(symbol, apiKey));

    // Assert
    expect(url.origin).toBe("https://www.alphavantage.co");
    expect(url.searchParams.get("function")).toBe("SYMBOL_SEARCH");
    expect(url.searchParams.get("keywords")).toBe("XEQT.TO");
    expect(url.searchParams.get("apikey")).toBe("av-key+2");
  });
});

describe("parseFinnhubNameSearchResponse", () => {
  it("prefers an exact symbol match over the first search result", () => {
    // Arrange
    const payload = {
      count: 2,
      result: [
        {
          description: "Vanguard S&P 500 Index",
          symbol: "VOOV",
          displaySymbol: "VOOV",
        },
        {
          description: "Vanguard S&P 500 ETF",
          symbol: "VOO",
          displaySymbol: "VOO",
        },
      ],
    };

    // Act
    const result = parseFinnhubNameSearchResponse(payload, "voo");

    // Assert
    expect(result).toEqual({
      ok: true,
      symbol: "VOO",
      name: "Vanguard S&P 500 ETF",
      provider: "finnhub",
    });
  });

  it("returns an error when Finnhub search returns no usable matches", () => {
    // Arrange
    const payload = { count: 0, result: [] };

    // Act
    const result = parseFinnhubNameSearchResponse(payload, "UNKNOWN");

    // Assert
    expect(result.ok).toBe(false);
  });
});

describe("parseAlphaVantageNameSearchResponse", () => {
  it("prefers an exact symbol match from bestMatches", () => {
    // Arrange
    const payload = {
      bestMatches: [
        { "1. symbol": "XEQT", "2. name": "Other Listing" },
        {
          "1. symbol": "XEQT.TO",
          "2. name": "iShares Core Equity ETF Portfolio",
        },
      ],
    };

    // Act
    const result = parseAlphaVantageNameSearchResponse(payload, "xeqt.to");

    // Assert
    expect(result).toEqual({
      ok: true,
      symbol: "XEQT.TO",
      name: "iShares Core Equity ETF Portfolio",
      provider: "alpha_vantage",
    });
  });

  it("flags Alpha Vantage rate limit notes on name search", () => {
    // Arrange
    const payload = { Note: "Thank you for using Alpha Vantage!" };

    // Act
    const result = parseAlphaVantageNameSearchResponse(payload, "VOO");

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.isRateLimit).toBe(true);
    }
  });
});

describe("fetchSecurityNameWithPriority", () => {
  it("prioritizes Finnhub over Alpha Vantage when both keys are configured", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createJsonResponse({
        result: [
          {
            description: "Vanguard S&P 500 ETF",
            symbol: "VOO",
            displaySymbol: "VOO",
          },
        ],
      }),
    );

    // Act
    const result = await fetchSecurityNameWithPriority(
      "voo",
      {
        provider: "alpha_vantage",
        finnhubApiKey: "fh-key",
        alphaVantageApiKey: "av-key",
      },
      { fetchImpl },
      storage,
    );

    // Assert
    expect(result).toEqual({
      ok: true,
      symbol: "VOO",
      name: "Vanguard S&P 500 ETF",
      provider: "finnhub",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("finnhub.io");
  });

  it("falls back to Alpha Vantage when Finnhub returns no match", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ result: [] }))
      .mockResolvedValueOnce(
        createJsonResponse({
          bestMatches: [
            {
              "1. symbol": "XEQT.TO",
              "2. name": "iShares Core Equity ETF Portfolio",
            },
          ],
        }),
      );

    // Act
    const result = await fetchSecurityNameWithPriority(
      "XEQT.TO",
      { finnhubApiKey: "fh-key", alphaVantageApiKey: "av-key" },
      { fetchImpl },
      storage,
    );

    // Assert
    expect(result).toEqual({
      ok: true,
      symbol: "XEQT.TO",
      name: "iShares Core Equity ETF Portfolio",
      provider: "alpha_vantage",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns missingKey error when neither provider key is configured", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const fetchImpl = vi.fn<typeof fetch>();

    // Act
    const result = await fetchSecurityNameWithPriority(
      "VOO",
      {},
      { fetchImpl },
      storage,
    );

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missingKey).toBe(true);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("isTsxTickerSymbol and symbol-based quote provider routing", () => {
  it("detects .TO tickers case-insensitively with whitespace normalized", () => {
    // Arrange
    const tsx = " xeqt.to ";
    const us = "VOO";
    const otherDot = "BRK.B";
    const falseSuffix = "TOTOR";

    // Act & Assert
    expect(isTsxTickerSymbol(tsx)).toBe(true);
    expect(isTsxTickerSymbol(us)).toBe(false);
    expect(isTsxTickerSymbol(otherDot)).toBe(false);
    expect(isTsxTickerSymbol(falseSuffix)).toBe(false);
  });

  it("routes .TO tickers to Alpha Vantage even when Finnhub is the configured provider", () => {
    // Arrange
    const storage = createMemoryStorage();
    const config = {
      provider: "finnhub" as const,
      finnhubApiKey: "fh-key",
      alphaVantageApiKey: "av-key",
    };

    // Act
    const tsxProvider = resolveQuoteProviderForSymbol(
      "vfv.to",
      config,
      storage,
    );
    const usProvider = resolveQuoteProviderForSymbol("VOO", config, storage);

    // Assert
    expect(tsxProvider).toBe("alpha_vantage");
    expect(usProvider).toBe("finnhub");
  });

  it("resolves the Alpha Vantage API key and metadata for .TO tickers", () => {
    // Arrange
    const storage = createMemoryStorage();
    const config = {
      provider: "finnhub" as const,
      finnhubApiKey: "fh-key",
      alphaVantageApiKey: "av-key",
    };

    // Act
    const resolved = resolveQuoteConfigForSymbol("XEQT.TO", config, storage);

    // Assert
    expect(resolved.provider).toBe("alpha_vantage");
    expect(resolved.apiKey).toBe("av-key");
    expect(resolved.meta.label).toBe("Alpha Vantage");
  });
});

describe("fetchStockQuotesWithRouting", () => {
  it("routes US tickers to Finnhub and .TO tickers to Alpha Vantage in the same batch", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const sleepImpl = vi
      .fn<(ms: number) => Promise<void>>()
      .mockResolvedValue();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ c: 510, t: 1798675200 }))
      .mockResolvedValueOnce(
        createJsonResponse({
          "Global Quote": {
            "01. symbol": "XEQT.TO",
            "05. price": "32.50",
            "07. latest trading day": "2026-12-31",
          },
        }),
      );
    const targets = [
      { id: "sec-1", symbol: "VOO" },
      { id: "sec-2", symbol: "XEQT.TO" },
    ];

    // Act
    const batch = await fetchStockQuotesWithRouting(
      targets,
      {
        provider: "finnhub",
        finnhubApiKey: "fh-key",
        alphaVantageApiKey: "av-key",
      },
      { fetchImpl, sleepImpl, storage },
    );

    // Assert
    expect(batch.succeededCount).toBe(2);
    expect(batch.failedCount).toBe(0);
    expect(batch.skippedCount).toBe(0);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("finnhub.io");
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain("alphavantage.co");
    expect(sleepImpl).not.toHaveBeenCalled();

    const summary = formatBatchQuoteSummary(batch, "finnhub");
    expect(summary.tone).toBe("success");
    expect(summary.title).toBe(
      "Updated 2 prices from Finnhub & Alpha Vantage.",
    );
  });

  it("skips .TO tickers when Alpha Vantage key is missing while still updating US tickers", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ c: 510, t: 1798675200 }));
    const targets = [
      { id: "sec-1", symbol: "VOO" },
      { id: "sec-2", symbol: "XEQT.TO" },
    ];

    // Act
    const batch = await fetchStockQuotesWithRouting(
      targets,
      { provider: "finnhub", finnhubApiKey: "fh-key" },
      { fetchImpl, storage },
    );

    // Assert
    expect(batch.succeededCount).toBe(1);
    expect(batch.failedCount).toBe(0);
    expect(batch.skippedCount).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(batch.results[1]?.provider).toBe("alpha_vantage");
    expect(batch.results[1]?.result.ok).toBe(false);

    const summary = formatBatchQuoteSummary(batch, "finnhub");
    expect(summary.tone).toBe("warning");
    expect(summary.title).toContain("1 skipped");
  });

  it("skips remaining .TO tickers on Alpha Vantage rate limit while still fetching US tickers", async () => {
    // Arrange
    const storage = createMemoryStorage();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          Information: "Rate limit exceeded (25 requests/day).",
        }),
      )
      .mockResolvedValueOnce(createJsonResponse({ c: 225, t: 1798675200 }));
    const targets = [
      { id: "sec-1", symbol: "XEQT.TO" },
      { id: "sec-2", symbol: "VFV.TO" },
      { id: "sec-3", symbol: "AAPL" },
    ];

    // Act
    const batch = await fetchStockQuotesWithRouting(
      targets,
      {
        provider: "finnhub",
        finnhubApiKey: "fh-key",
        alphaVantageApiKey: "av-key",
      },
      { fetchImpl, delayMs: 0, storage },
    );

    // Assert
    expect(batch.succeededCount).toBe(1);
    expect(batch.failedCount).toBe(1);
    expect(batch.skippedCount).toBe(1);
    expect(batch.rateLimited).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("alphavantage.co");
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain("finnhub.io");

    const summary = formatBatchQuoteSummary(batch, "finnhub");
    expect(summary.tone).toBe("warning");
    expect(summary.title).toContain("Alpha Vantage rate limit reached");
    expect(summary.title).toContain("updated 1");
    expect(summary.title).toContain("skipped 1");
  });
});
