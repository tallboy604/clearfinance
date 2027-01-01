import type { DrillDownContext, FlowType } from "../types/finance";
import {
  clampMonthCount,
  isValidYearMonth,
  type ReportPeriod,
  toYearMonth,
} from "./dateRange";

export type SuiteApp = "suite" | "cashflow" | "fire";
export type NavTab = "report" | "transactions" | "manage" | "settings";
export type FireNavTab =
  | "projection"
  | "portfolio"
  | "income"
  | "expenses"
  | "people-accounts"
  | "settings";
export type FireProjectionSubTab =
  "overview" | "basic" | "montecarlo" | "backtesting";
export type FirePortfolioSubTab =
  "overview" | "assets" | "securities" | "valuations";
export type FireIncomeSubTab =
  "overview" | "employment" | "pensions" | "windfalls";
export type FireExpenseSubTab = "overview" | "regular" | "infrequent" | "tax";
export type FirePeopleAccountsSubTab = "people" | "accounts";
export type FireSettingsSubTab = "display" | "quotes" | "storage" | "about";

export type ReportSubTab =
  "overview" | "category-month" | "tag-month" | "account-month" | "comparison";
export type ManageSubTab = "categories" | "tags" | "rules" | "accounts";
export type SettingsSubTab = "display" | "export" | "storage" | "about";

export type TxSortField =
  "date" | "description" | "category" | "amount" | "account";

export interface TxUrlFilters {
  search?: string;
  flowFilter?: "all" | FlowType | "uncategorized" | "duplicates" | "excluded";
  categoryFilter?: string;
  tagFilter?: string;
  startYm?: string;
  endYm?: string;
  yearFilter?: string;
  monthFilter?: string;
  accountFilter?: string;
  minAmount?: string;
  maxAmount?: string;
  sortField?: TxSortField;
  sortAsc?: boolean;
  page?: number;
}

export interface AppUrlState {
  suiteApp?: SuiteApp;
  activeTab: NavTab;
  reportSubTab: ReportSubTab;
  manageSubTab: ManageSubTab;
  settingsSubTab: SettingsSubTab;
  fireTab?: FireNavTab;
  fireProjectionSubTab?: FireProjectionSubTab;
  firePortfolioSubTab?: FirePortfolioSubTab;
  fireIncomeSubTab?: FireIncomeSubTab;
  fireExpenseSubTab?: FireExpenseSubTab;
  firePeopleAccountsSubTab?: FirePeopleAccountsSubTab;
  fireSettingsSubTab?: FireSettingsSubTab;
  reportYear?: number;
  reportPeriod?: ReportPeriod;
  compYear?: number;
  compMode?: "monthly" | "annual";
  txFilters?: TxUrlFilters;
  drillDown?: DrillDownContext | null;
}

const APP_ROUTE_SUFFIX_RE =
  /\/(?:home|suite|fire(?:\/(?:projection(?:\/(?:overview|basic|table|schedule|modeling|montecarlo|backtesting|backtest|historical))?|checklist|portfolio(?:\/(?:overview|assets|securities|valuations|asset-classes))?|income(?:\/(?:overview|employment|pensions|windfalls|people))?|expenses(?:\/(?:overview|regular|infrequent|tax))?|people-accounts(?:\/(?:people|accounts))?|settings(?:\/(?:display|quotes|storage|about|accounts))?))?|report(?:\/(?:overview|categories|category-month|tags|tag-month|accounts|account-month|comparison|yoy))?|transactions|tx|manage(?:\/(?:categories|tags|rules|accounts))?|settings(?:\/(?:categories|tags|rules|accounts|display|export|storage|about))?)$/i;

const REDIRECT_ROUTE_PARAM = "__route";

/**
 * Normalizes a path string, removing trailing slashes.
 */
function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "" || trimmed === "/") return "/";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, "") || "/";
}

/**
 * Normalizes a base/context path: '' at root, or '/subpath' with no trailing slash.
 */
function normalizeBasePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "" || trimmed === "/" || trimmed === "." || trimmed === "./")
    return "";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, "");
}

/**
 * Infers the deployment context path from the initial browser pathname
 * before any history.replaceState / pushState rewrites occur.
 */
export function detectBasePathFromPathname(pathname: string): string {
  let clean = normalizePath(pathname);
  if (clean.toLowerCase().endsWith("/index.html")) {
    clean = normalizePath(clean.slice(0, -"/index.html".length));
  }
  if (clean === "/") return "";
  const match = clean.match(APP_ROUTE_SUFFIX_RE);
  if (match && match.index !== undefined) {
    return normalizeBasePath(clean.slice(0, match.index));
  }
  return normalizeBasePath(clean);
}

let cachedBasePath: string | null = null;
let didAttemptRedirectRestore = false;

/**
 * Restores a deep link forwarded from static 404.html (e.g. GitHub Pages) via `?__route=...`.
 * Preserves any deployment context path (such as `/clearfinance`) while restoring the intended path and query string.
 */
export function restoreRedirectedRoute(): void {
  if (didAttemptRedirectRestore) return;
  didAttemptRedirectRestore = true;

  if (typeof window === "undefined" || !window.location) return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has(REDIRECT_ROUTE_PARAM)) return;

    const rawRoute = params.get(REDIRECT_ROUTE_PARAM) || "/";
    params.delete(REDIRECT_ROUTE_PARAM);

    let rootPath = normalizePath(window.location.pathname);
    if (rootPath.toLowerCase().endsWith("/index.html")) {
      rootPath = normalizePath(rootPath.slice(0, -"/index.html".length));
    }
    const cleanBase = rootPath === "/" ? "" : normalizeBasePath(rootPath);
    cachedBasePath = cleanBase;

    const normalizedIntended = rawRoute.startsWith("/")
      ? rawRoute
      : `/${rawRoute}`;
    const qIdx = normalizedIntended.indexOf("?");
    const routePath =
      qIdx >= 0
        ? normalizePath(normalizedIntended.slice(0, qIdx))
        : normalizePath(normalizedIntended);
    const routeSearch = qIdx >= 0 ? normalizedIntended.slice(qIdx + 1) : "";

    const mergedParams = new URLSearchParams(routeSearch);
    params.forEach((value, key) => {
      if (!mergedParams.has(key)) mergedParams.set(key, value);
    });
    const mergedQuery = mergedParams.toString();
    const targetPath =
      routePath === "/" ? `${cleanBase || ""}/` : `${cleanBase}${routePath}`;
    const targetUrl =
      targetPath +
      (mergedQuery ? `?${mergedQuery}` : "") +
      (window.location.hash || "");

    window.history.replaceState(null, "", targetUrl);
  } catch {
    // Ignore errors in sandboxed/non-browser environments
  }
}

restoreRedirectedRoute();

/**
 * Returns the app's deployment context path (e.g. '/my-repo' on GitHub Pages, or '' at root).
 * Captured once from the initial location before any URL rewriting occurs.
 */
export function getBasePath(): string {
  restoreRedirectedRoute();
  if (cachedBasePath !== null) return cachedBasePath;

  const configuredBase =
    typeof import.meta !== "undefined" && import.meta.env
      ? String(import.meta.env.BASE_URL ?? "")
      : "";
  if (configuredBase.startsWith("/") && configuredBase !== "/") {
    cachedBasePath = normalizeBasePath(configuredBase);
    return cachedBasePath;
  }

  if (typeof window !== "undefined" && window.location) {
    cachedBasePath = detectBasePathFromPathname(window.location.pathname);
    return cachedBasePath;
  }

  return "";
}

/**
 * Strips the deployment context path prefix from a pathname so route parsing sees app-relative paths.
 */
export function stripBasePath(pathname: string, basePath: string): string {
  const normalized = normalizePath(pathname);
  const cleanBase = normalizeBasePath(basePath);
  if (!cleanBase) return normalized;
  if (normalized === cleanBase) return "/";
  if (normalized.startsWith(`${cleanBase}/`)) {
    return normalizePath(normalized.slice(cleanBase.length));
  }
  return normalized;
}

/**
 * Resolves a public asset path (e.g. 'assets/clear-cashflow-logo.png') to a context-path-safe
 * absolute URL so it keeps loading regardless of how deep the rewritten route path is.
 */
export function getAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\.?\//, "");
  const base = getBasePath();
  return `${base}/${clean}`;
}

function parseQueryEncodedRoute(rawRoute: string): {
  pathname: string;
  searchParams: URLSearchParams;
} {
  const normalizedIntended = rawRoute.startsWith("/")
    ? rawRoute
    : `/${rawRoute}`;
  const qIdx = normalizedIntended.indexOf("?");
  return {
    pathname:
      qIdx >= 0
        ? normalizePath(normalizedIntended.slice(0, qIdx))
        : normalizePath(normalizedIntended),
    searchParams: new URLSearchParams(
      qIdx >= 0 ? normalizedIntended.slice(qIdx + 1) : "",
    ),
  };
}

function parseHashRoute(
  hash: string,
  rawSearch: URLSearchParams,
): { pathname: string; searchParams: URLSearchParams } {
  const hashNormalized = hash.startsWith("/") ? hash : `/${hash}`;
  const qIndex = hashNormalized.indexOf("?");
  if (qIndex >= 0) {
    return {
      pathname: normalizePath(hashNormalized.substring(0, qIndex)),
      searchParams: new URLSearchParams(hashNormalized.substring(qIndex + 1)),
    };
  }
  return {
    pathname: normalizePath(hashNormalized),
    searchParams: rawSearch,
  };
}

/**
 * Extracts pathname and search params either from HTML5 location or hash fallback.
 */
function getEffectiveLocation(
  loc: Location = window.location,
  basePath?: string,
): {
  pathname: string;
  searchParams: URLSearchParams;
} {
  restoreRedirectedRoute();
  const resolvedBase =
    basePath !== undefined ? normalizeBasePath(basePath) : getBasePath();
  const rawSearch = new URLSearchParams(loc.search);
  const redirectedRoute = rawSearch.get(REDIRECT_ROUTE_PARAM);
  if (redirectedRoute) {
    return parseQueryEncodedRoute(redirectedRoute);
  }

  const strippedPathname = stripBasePath(loc.pathname, resolvedBase);
  const hash = loc.hash ? loc.hash.replace(/^#/, "") : "";
  if (hash.startsWith("/") || (strippedPathname === "/" && hash.length > 0)) {
    return parseHashRoute(hash, rawSearch);
  }

  return {
    pathname: strippedPathname,
    searchParams: rawSearch,
  };
}

interface ParsedNavTabs {
  suiteApp: SuiteApp;
  activeTab: NavTab;
  reportSubTab: ReportSubTab;
  manageSubTab: ManageSubTab;
  settingsSubTab: SettingsSubTab;
  fireTab: FireNavTab;
  fireProjectionSubTab: FireProjectionSubTab;
  firePortfolioSubTab: FirePortfolioSubTab;
  fireIncomeSubTab: FireIncomeSubTab;
  fireExpenseSubTab: FireExpenseSubTab;
  firePeopleAccountsSubTab: FirePeopleAccountsSubTab;
  fireSettingsSubTab: FireSettingsSubTab;
}

const FIRE_PROJECTION_SUBTAB_MAP: Record<string, FireProjectionSubTab> = {
  basic: "basic",
  table: "basic",
  schedule: "basic",
  montecarlo: "montecarlo",
  modeling: "montecarlo",
  backtesting: "backtesting",
  backtest: "backtesting",
  historical: "backtesting",
  overview: "overview",
};

const REPORT_SUBTAB_MAP: Record<string, ReportSubTab> = {
  categories: "category-month",
  "category-month": "category-month",
  tags: "tag-month",
  "tag-month": "tag-month",
  accounts: "account-month",
  "account-month": "account-month",
  comparison: "comparison",
  yoy: "comparison",
};

const MANAGE_SUBTAB_SET = new Set<string>([
  "categories",
  "tags",
  "rules",
  "accounts",
]);

const SETTINGS_SUBTAB_SET = new Set<string>([
  "display",
  "export",
  "storage",
  "about",
]);

function createDefaultNavTabs(): ParsedNavTabs {
  return {
    suiteApp: "cashflow",
    activeTab: "report",
    reportSubTab: "overview",
    manageSubTab: "categories",
    settingsSubTab: "display",
    fireTab: "projection",
    fireProjectionSubTab: "overview",
    firePortfolioSubTab: "overview",
    fireIncomeSubTab: "overview",
    fireExpenseSubTab: "overview",
    firePeopleAccountsSubTab: "people",
    fireSettingsSubTab: "display",
  };
}

function applyFirePortfolioSubTab(tertiary: string, tabs: ParsedNavTabs): void {
  tabs.fireTab = "portfolio";
  if (tertiary === "asset-classes") {
    tabs.firePortfolioSubTab = "assets";
  } else if (
    ["overview", "assets", "securities", "valuations"].includes(tertiary)
  ) {
    tabs.firePortfolioSubTab = tertiary as FirePortfolioSubTab;
  }
}

function applyFireIncomeSubTab(tertiary: string, tabs: ParsedNavTabs): void {
  if (tertiary === "people") {
    tabs.fireTab = "people-accounts";
    tabs.firePeopleAccountsSubTab = "people";
    return;
  }
  tabs.fireTab = "income";
  if (["overview", "employment", "pensions", "windfalls"].includes(tertiary)) {
    tabs.fireIncomeSubTab = tertiary as FireIncomeSubTab;
  }
}

function applyFireSettingsSubTab(tertiary: string, tabs: ParsedNavTabs): void {
  if (tertiary === "accounts") {
    tabs.fireTab = "portfolio";
    return;
  }
  tabs.fireTab = "settings";
  if (["display", "quotes", "storage", "about"].includes(tertiary)) {
    tabs.fireSettingsSubTab = tertiary as FireSettingsSubTab;
  }
}

function parseFireNavTabs(
  secondary: string,
  tertiary: string,
  tabs: ParsedNavTabs,
): ParsedNavTabs {
  tabs.suiteApp = "fire";
  if (secondary === "portfolio") {
    applyFirePortfolioSubTab(tertiary, tabs);
    return tabs;
  }
  if (secondary === "income") {
    applyFireIncomeSubTab(tertiary, tabs);
    return tabs;
  }
  if (secondary === "expenses") {
    tabs.fireTab = "expenses";
    if (["overview", "regular", "infrequent", "tax"].includes(tertiary)) {
      tabs.fireExpenseSubTab = tertiary as FireExpenseSubTab;
    }
    return tabs;
  }
  if (secondary === "people-accounts") {
    tabs.fireTab = "people-accounts";
    tabs.firePeopleAccountsSubTab = "people";
    return tabs;
  }
  if (secondary === "settings") {
    applyFireSettingsSubTab(tertiary, tabs);
    return tabs;
  }
  tabs.fireTab = "projection";
  if (secondary === "projection") {
    tabs.fireProjectionSubTab =
      FIRE_PROJECTION_SUBTAB_MAP[tertiary] ?? "overview";
  }
  return tabs;
}

function applyCashflowManageOrSettingsTab(
  primary: string,
  secondary: string,
  tabs: ParsedNavTabs,
): ParsedNavTabs {
  if (primary === "manage" || MANAGE_SUBTAB_SET.has(secondary)) {
    tabs.activeTab = "manage";
    if (MANAGE_SUBTAB_SET.has(secondary)) {
      tabs.manageSubTab = secondary as ManageSubTab;
    }
    return tabs;
  }
  tabs.activeTab = "settings";
  if (SETTINGS_SUBTAB_SET.has(secondary)) {
    tabs.settingsSubTab = secondary as SettingsSubTab;
  }
  return tabs;
}

function parseNavTabsFromPath(pathname: string): ParsedNavTabs {
  const tabs = createDefaultNavTabs();
  const segments = pathname.split("/").filter(Boolean);
  const primary = segments[0]?.toLowerCase() || "";
  const secondary = segments[1]?.toLowerCase() || "";
  const tertiary = segments[2]?.toLowerCase() || "";

  if (primary === "" || primary === "home" || primary === "suite") {
    tabs.suiteApp = "suite";
    return tabs;
  }
  if (primary === "fire") {
    return parseFireNavTabs(secondary, tertiary, tabs);
  }
  if (primary === "transactions" || primary === "tx") {
    tabs.activeTab = "transactions";
    return tabs;
  }
  if (primary === "manage" || primary === "settings") {
    return applyCashflowManageOrSettingsTab(primary, secondary, tabs);
  }
  tabs.activeTab = "report";
  tabs.reportSubTab = REPORT_SUBTAB_MAP[secondary] ?? "overview";
  return tabs;
}

function parseOptionalIntParam(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseReportQueryParams(
  searchParams: URLSearchParams,
  activeTab: NavTab,
  reportSubTab: ReportSubTab,
): {
  reportYear?: number;
  reportPeriod?: ReportPeriod;
  compYear?: number;
  compMode?: "monthly" | "annual";
} {
  const reportYear = parseOptionalIntParam(searchParams.get("year"));
  let reportPeriod: ReportPeriod | undefined;
  if (activeTab === "report" && reportSubTab !== "comparison") {
    const fromParam = searchParams.get("from");
    if (fromParam && isValidYearMonth(fromParam)) {
      const parsedMonths = parseOptionalIntParam(searchParams.get("months"));
      reportPeriod = {
        startYm: fromParam,
        monthCount: clampMonthCount(parsedMonths ?? 12),
      };
    }
  }
  const compYear = parseOptionalIntParam(
    searchParams.get("compYear") || searchParams.get("comparisonYear"),
  );
  const modeParam = searchParams.get("mode");
  const compMode =
    modeParam === "annual" || modeParam === "monthly" ? modeParam : undefined;
  return { reportYear, reportPeriod, compYear, compMode };
}

function parseLegacyTxYearMonth(
  searchParams: URLSearchParams,
  txFilters: TxUrlFilters,
): void {
  const legacyYear = parseInt(searchParams.get("txYear") || "all", 10);
  const legacyMonth = parseInt(searchParams.get("txMonth") || "all", 10);
  if (!Number.isFinite(legacyYear) || legacyYear < 1900 || legacyYear > 2200) {
    return;
  }
  if (Number.isFinite(legacyMonth) && legacyMonth >= 0 && legacyMonth <= 11) {
    const ym = toYearMonth(legacyYear, legacyMonth);
    txFilters.startYm = ym;
    txFilters.endYm = ym;
    return;
  }
  txFilters.startYm = toYearMonth(legacyYear, 0);
  txFilters.endYm = toYearMonth(legacyYear, 11);
}

function parseTxYearMonthBoundary(rawVal: string): string | undefined {
  if (rawVal === "all") return "";
  return isValidYearMonth(rawVal) ? rawVal : undefined;
}

function parseTxNonNegativeAmountParam(raw: string | null): string | undefined {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? trimmed : undefined;
}

const VALID_TX_FLOW_FILTERS = new Set<string>([
  "all",
  "income",
  "expense",
  "uncategorized",
  "duplicates",
  "excluded",
]);

const VALID_TX_SORT_FIELDS = new Set<string>([
  "date",
  "description",
  "category",
  "amount",
  "account",
]);

function parseTxDateAndAmountFilters(
  searchParams: URLSearchParams,
  txFilters: TxUrlFilters,
): void {
  const hasFrom = searchParams.has("from");
  const hasTo = searchParams.has("to");
  if (hasFrom) {
    const parsedFrom = parseTxYearMonthBoundary(searchParams.get("from") || "");
    if (parsedFrom !== undefined) txFilters.startYm = parsedFrom;
  }
  if (hasTo) {
    const parsedTo = parseTxYearMonthBoundary(searchParams.get("to") || "");
    if (parsedTo !== undefined) txFilters.endYm = parsedTo;
  }
  if (
    !hasFrom &&
    !hasTo &&
    (searchParams.has("txYear") || searchParams.has("txMonth"))
  ) {
    parseLegacyTxYearMonth(searchParams, txFilters);
  }
  const minAmt = parseTxNonNegativeAmountParam(searchParams.get("minAmt"));
  if (minAmt !== undefined) txFilters.minAmount = minAmt;
  const maxAmt = parseTxNonNegativeAmountParam(searchParams.get("maxAmt"));
  if (maxAmt !== undefined) txFilters.maxAmount = maxAmt;
}

function parseTxSortAndPageParams(
  searchParams: URLSearchParams,
  txFilters: TxUrlFilters,
): void {
  const sort = searchParams.get("sort");
  if (sort && VALID_TX_SORT_FIELDS.has(sort)) {
    txFilters.sortField = sort as TxSortField;
  }
  if (searchParams.has("dir")) {
    txFilters.sortAsc = searchParams.get("dir") === "asc";
  }
  const pageNum = parseOptionalIntParam(searchParams.get("page"));
  if (pageNum !== undefined && pageNum >= 1) {
    txFilters.page = pageNum;
  }
}

function parseTxFiltersFromParams(
  searchParams: URLSearchParams,
  activeTab: NavTab,
): TxUrlFilters {
  const txFilters: TxUrlFilters = {};
  if (searchParams.has("q")) txFilters.search = searchParams.get("q") || "";
  const flow = searchParams.get("flow");
  if (flow && VALID_TX_FLOW_FILTERS.has(flow)) {
    txFilters.flowFilter = flow as TxUrlFilters["flowFilter"];
  }
  if (searchParams.has("cat")) {
    txFilters.categoryFilter = searchParams.get("cat") || "__ALL__";
  }
  if (searchParams.has("tag")) {
    txFilters.tagFilter = searchParams.get("tag") || "__ALL__";
  }
  if (activeTab === "transactions") {
    parseTxDateAndAmountFilters(searchParams, txFilters);
  }
  if (searchParams.has("acct")) {
    txFilters.accountFilter = searchParams.get("acct") || "all";
  }
  parseTxSortAndPageParams(searchParams, txFilters);
  return txFilters;
}

function parseDrillYearValue(
  raw: string | null,
): DrillDownContext["year"] | undefined {
  if (!raw) return undefined;
  return raw === "all" ? "all" : parseInt(raw, 10);
}

function parseDrillMonthsArray(raw: string | null): number[] | undefined {
  if (!raw) return undefined;
  return raw
    .split(",")
    .map((n) => parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));
}

function parseValidYmParam(raw: string | null): string | undefined {
  return raw && isValidYearMonth(raw) ? raw : undefined;
}

function parseDrillDownFromParams(
  searchParams: URLSearchParams,
): DrillDownContext | null {
  if (!searchParams.has("drill") && !searchParams.has("drillTitle")) {
    return null;
  }
  const drillYmsStr = searchParams.get("drillYms");
  const parsedDrillYms = drillYmsStr
    ? drillYmsStr.split(",").filter((ym) => isValidYearMonth(ym))
    : undefined;
  const drillMonthStr = searchParams.get("drillMonth");
  const drillCatsStr = searchParams.get("drillCats");
  const drillTagsStr = searchParams.get("drillTags");
  const drillFlow = searchParams.get("drillFlow");

  return {
    title: searchParams.get("drillTitle") || "Transactions",
    subtitle: searchParams.get("drillSub") || "",
    year: parseDrillYearValue(searchParams.get("drillYear")),
    month: drillMonthStr ? parseInt(drillMonthStr, 10) : null,
    months: parseDrillMonthsArray(searchParams.get("drillMonths")),
    startYm: parseValidYmParam(searchParams.get("drillStartYm")),
    endYm: parseValidYmParam(searchParams.get("drillEndYm")),
    yms:
      parsedDrillYms && parsedDrillYms.length > 0 ? parsedDrillYms : undefined,
    categoryId: searchParams.get("drillCat") || null,
    categoryIds: drillCatsStr ? drillCatsStr.split(",") : undefined,
    tagId: searchParams.get("drillTag") || null,
    tagIds: drillTagsStr ? drillTagsStr.split(",") : undefined,
    includeChildren: searchParams.get("drillChildren") === "1",
    flowType: drillFlow ? (drillFlow as FlowType | "all") : undefined,
    account: searchParams.get("drillAcct") || null,
    includeExcluded: searchParams.get("drillExcluded") === "1",
    amountSign:
      (searchParams.get("drillSign") as "positive" | "negative") || undefined,
  };
}

/**
 * Parses current URL into structured application state.
 */
export function parseUrlState(loc?: Location, basePath?: string): AppUrlState {
  const { pathname, searchParams } = getEffectiveLocation(loc, basePath);
  const tabs = parseNavTabsFromPath(pathname);
  const reportParams = parseReportQueryParams(
    searchParams,
    tabs.activeTab,
    tabs.reportSubTab,
  );
  const txFilters = parseTxFiltersFromParams(searchParams, tabs.activeTab);
  const drillDown = parseDrillDownFromParams(searchParams);

  return {
    ...tabs,
    ...reportParams,
    txFilters,
    drillDown,
  };
}

function buildFireRoutePath(state: AppUrlState): string {
  const fTab = state.fireTab || "projection";
  const subByTab: Record<string, string | undefined> = {
    projection: state.fireProjectionSubTab || "overview",
    portfolio: state.firePortfolioSubTab || "overview",
    settings: state.fireSettingsSubTab || "display",
    income: state.fireIncomeSubTab || "overview",
    expenses: state.fireExpenseSubTab || "overview",
    "people-accounts": "people",
  };
  const sub = subByTab[fTab];
  return sub ? `/fire/${fTab}/${sub}` : `/fire/${fTab}`;
}

function appendTxFilterDateParams(
  params: URLSearchParams,
  filters: TxUrlFilters,
): void {
  if (filters.startYm === "") params.set("from", "all");
  else if (filters.startYm) params.set("from", filters.startYm);

  if (filters.endYm === "") params.set("to", "all");
  else if (filters.endYm) params.set("to", filters.endYm);
}

function setParamIfNotEqual(
  params: URLSearchParams,
  key: string,
  val: string | undefined,
  ignoredVal: string,
): void {
  if (val && val !== ignoredVal) params.set(key, val);
}

function appendTxFilterAmountAndSortParams(
  params: URLSearchParams,
  filters: TxUrlFilters,
): void {
  if (filters.minAmount?.trim()) params.set("minAmt", filters.minAmount.trim());
  if (filters.maxAmount?.trim()) params.set("maxAmt", filters.maxAmount.trim());
  setParamIfNotEqual(params, "sort", filters.sortField, "date");
  if (filters.sortAsc) params.set("dir", "asc");
  if (filters.page && filters.page > 1)
    params.set("page", String(filters.page));
}

function appendTxFilterParams(
  params: URLSearchParams,
  filters?: TxUrlFilters,
): void {
  if (!filters) return;
  if (filters.search?.trim()) params.set("q", filters.search.trim());
  setParamIfNotEqual(params, "flow", filters.flowFilter, "all");
  setParamIfNotEqual(params, "cat", filters.categoryFilter, "__ALL__");
  setParamIfNotEqual(params, "tag", filters.tagFilter, "__ALL__");
  appendTxFilterDateParams(params, filters);
  setParamIfNotEqual(params, "acct", filters.accountFilter, "all");
  appendTxFilterAmountAndSortParams(params, filters);
}

const REPORT_ROUTE_PATHS: Record<ReportSubTab, string> = {
  "category-month": "/report/categories",
  "tag-month": "/report/tags",
  "account-month": "/report/accounts",
  comparison: "/report/comparison",
  overview: "/report/overview",
};

function buildReportRouteAndParams(
  state: AppUrlState,
  params: URLSearchParams,
): string {
  const sub = state.reportSubTab || "overview";
  if (sub === "comparison") {
    if (state.reportYear) params.set("year", String(state.reportYear));
    if (state.compYear) params.set("compYear", String(state.compYear));
    if (state.compMode && state.compMode !== "monthly") {
      params.set("mode", state.compMode);
    }
  } else if (state.reportPeriod) {
    params.set("from", state.reportPeriod.startYm);
    params.set(
      "months",
      String(clampMonthCount(state.reportPeriod.monthCount)),
    );
  } else if (state.reportYear) {
    params.set("year", String(state.reportYear));
  }
  return REPORT_ROUTE_PATHS[sub] ?? "/report/overview";
}

function setParamIfDefined(
  params: URLSearchParams,
  key: string,
  val: string | number | null | undefined,
): void {
  if (val !== null && val !== undefined && val !== "") {
    params.set(key, String(val));
  }
}

function setJoinedArrayParam(
  params: URLSearchParams,
  key: string,
  arr: Array<string | number> | undefined,
): void {
  if (arr && arr.length > 0) params.set(key, arr.join(","));
}

function appendDrillDownParams(
  params: URLSearchParams,
  drillDown?: DrillDownContext | null,
): void {
  if (!drillDown) return;
  params.set("drill", "1");
  setParamIfDefined(params, "drillTitle", drillDown.title);
  setParamIfDefined(params, "drillSub", drillDown.subtitle);
  setParamIfDefined(params, "drillYear", drillDown.year);
  setParamIfDefined(params, "drillMonth", drillDown.month);
  setJoinedArrayParam(params, "drillMonths", drillDown.months);
  setParamIfDefined(params, "drillStartYm", drillDown.startYm);
  setParamIfDefined(params, "drillEndYm", drillDown.endYm);
  setJoinedArrayParam(params, "drillYms", drillDown.yms);
  setParamIfDefined(params, "drillCat", drillDown.categoryId);
  setJoinedArrayParam(params, "drillCats", drillDown.categoryIds);
  setParamIfDefined(params, "drillTag", drillDown.tagId);
  setJoinedArrayParam(params, "drillTags", drillDown.tagIds);
  if (drillDown.includeChildren) params.set("drillChildren", "1");
  setParamIfNotEqual(params, "drillFlow", drillDown.flowType, "all");
  setParamIfDefined(params, "drillAcct", drillDown.account);
  if (drillDown.includeExcluded) params.set("drillExcluded", "1");
  setParamIfDefined(params, "drillSign", drillDown.amountSign);
}

/**
 * Builds the canonical URL pathname (preserving the deployment context path) and query string from app state.
 */
export function buildUrl(state: AppUrlState, basePath?: string): string {
  const resolvedBase =
    basePath !== undefined ? normalizeBasePath(basePath) : getBasePath();
  const params = new URLSearchParams();
  let path = "/";

  if (state.suiteApp === "fire") {
    path = buildFireRoutePath(state);
  } else if (state.suiteApp !== "suite") {
    if (state.activeTab === "transactions") {
      path = "/transactions";
      appendTxFilterParams(params, state.txFilters);
    } else if (state.activeTab === "manage") {
      path = `/manage/${state.manageSubTab || "categories"}`;
    } else if (state.activeTab === "settings") {
      path = `/settings/${state.settingsSubTab || "display"}`;
    } else {
      path = buildReportRouteAndParams(state, params);
    }
  }

  appendDrillDownParams(params, state.drillDown);

  const fullPath = resolvedBase ? `${resolvedBase}${path}` : path;
  const queryString = params.toString();
  return queryString ? `${fullPath}?${queryString}` : fullPath;
}

function applyHashFallbackUrl(
  safeTarget: string,
  base: string,
  replace: boolean,
): void {
  try {
    const basePathOnly = safeTarget.split("?")[0];
    const hashPath = base ? stripBasePath(basePathOnly, base) : basePathOnly;
    const qIdx = safeTarget.indexOf("?");
    const hashTarget =
      qIdx >= 0 ? `${hashPath}${safeTarget.slice(qIdx)}` : hashPath;
    const desiredHash = `#${hashTarget}`;
    if (window.location.hash === desiredHash) return;
    if (replace) {
      window.location.replace(desiredHash);
    } else {
      window.location.hash = hashTarget;
    }
  } catch {
    // Ignore fallback failure
  }
}

/**
 * Updates browser URL safely using pushState or replaceState,
 * preserving the deployment context path and falling back to hash if pushState is sandboxed.
 */
export function updateBrowserUrl(targetUrl: string, replace = false): void {
  const base = getBasePath();
  const needsBasePrefix =
    Boolean(base) &&
    targetUrl.startsWith("/") &&
    targetUrl !== base &&
    !targetUrl.startsWith(`${base}/`);
  const safeTarget = needsBasePrefix ? `${base}${targetUrl}` : targetUrl;

  try {
    const currentUrl = window.location.pathname + window.location.search;
    if (currentUrl === safeTarget) return;
    if (replace) {
      window.history.replaceState(null, "", safeTarget);
    } else {
      window.history.pushState(null, "", safeTarget);
    }
  } catch {
    applyHashFallbackUrl(safeTarget, base, replace);
  }
}

export interface DocumentTitleParams {
  suiteApp: SuiteApp;
  activeTab: NavTab;
  reportSubTab: ReportSubTab;
  manageSubTab: ManageSubTab;
  settingsSubTab: SettingsSubTab;
  hasDrillDown: boolean;
  fireTab: FireNavTab;
  fireProjectionSubTab: FireProjectionSubTab;
  firePortfolioSubTab: FirePortfolioSubTab;
  fireIncomeSubTab: FireIncomeSubTab;
  fireExpenseSubTab: FireExpenseSubTab;
  firePeopleAccountsSubTab: FirePeopleAccountsSubTab;
  fireSettingsSubTab: FireSettingsSubTab;
}

const FIRE_SUBTAB_TITLES: Record<FireNavTab, Record<string, string>> = {
  projection: {
    basic: "Basic Schedule",
    montecarlo: "Monte Carlo",
    backtesting: "Back Test",
    overview: "Overview",
  },
  portfolio: {
    assets: "Assets",
    securities: "Stocks & ETFs",
    valuations: "Valuations",
    overview: "Overview",
  },
  income: {
    employment: "Employment",
    pensions: "Pensions",
    windfalls: "Windfalls",
    overview: "Overview",
  },
  expenses: {
    regular: "Regular Annual",
    infrequent: "Infrequent",
    tax: "Income Tax",
    overview: "Overview",
  },
  "people-accounts": {
    accounts: "Accounts",
    people: "People",
  },
  settings: {
    quotes: "Stock Quotes",
    storage: "Storage",
    about: "About",
    display: "Display",
  },
};

const FIRE_TAB_LABELS: Record<FireNavTab, string> = {
  projection: "Future Forecast",
  portfolio: "Portfolio",
  income: "Income",
  expenses: "Expenses",
  "people-accounts": "People",
  settings: "Settings",
};

const CASHFLOW_MANAGE_LABELS: Record<ManageSubTab, string> = {
  categories: "Categories",
  tags: "Tags",
  rules: "Rules",
  accounts: "Accounts",
};

const CASHFLOW_SETTINGS_LABELS: Record<SettingsSubTab, string> = {
  display: "Display",
  export: "Export",
  storage: "Storage",
  about: "About",
};

const CASHFLOW_REPORT_LABELS: Record<ReportSubTab, string> = {
  "category-month": "By Category",
  "tag-month": "By Tag",
  "account-month": "By Account",
  comparison: "Year Comparison",
  overview: "Overview",
};

function resolveFireSubTabKey(params: DocumentTitleParams): string {
  const map: Record<FireNavTab, string> = {
    projection: params.fireProjectionSubTab,
    portfolio: params.firePortfolioSubTab,
    income: params.fireIncomeSubTab,
    expenses: params.fireExpenseSubTab,
    "people-accounts": params.firePeopleAccountsSubTab,
    settings: params.fireSettingsSubTab,
  };
  return map[params.fireTab] ?? "";
}

/**
 * Formats the browser document title for analytics and tab clarity across the suite.
 */
export function buildAppDocumentTitle(params: DocumentTitleParams): string {
  if (params.suiteApp === "suite") {
    return "ClearFinance — Personal Cashflow & Financial Independence Suite";
  }

  if (params.suiteApp === "fire") {
    const subKey = resolveFireSubTabKey(params);
    const subLabel =
      FIRE_SUBTAB_TITLES[params.fireTab]?.[subKey] ??
      FIRE_SUBTAB_TITLES[params.fireTab]?.overview ??
      "Overview";
    return `${FIRE_TAB_LABELS[params.fireTab]} · ${subLabel} — ClearFIRE | ClearFinance`;
  }

  let cashflowSectionTitle: string;
  if (params.activeTab === "transactions") {
    cashflowSectionTitle = "Transactions";
  } else if (params.activeTab === "manage") {
    cashflowSectionTitle = `Manage · ${CASHFLOW_MANAGE_LABELS[params.manageSubTab] ?? "Categories"}`;
  } else if (params.activeTab === "settings") {
    cashflowSectionTitle = `Settings · ${CASHFLOW_SETTINGS_LABELS[params.settingsSubTab] ?? "Display"}`;
  } else {
    const reportLabel =
      CASHFLOW_REPORT_LABELS[params.reportSubTab] ?? "Overview";
    cashflowSectionTitle = params.hasDrillDown
      ? `Reports · ${reportLabel} (Drill-Down)`
      : `Reports · ${reportLabel}`;
  }

  return `${cashflowSectionTitle} — ClearCashflow | ClearFinance`;
}

/**
 * Computes the coarse navigation key used to decide between pushState and replaceState.
 */
export function buildMajorNavKey(
  params: Omit<DocumentTitleParams, "hasDrillDown"> & {
    hasDrillDown: boolean;
    periodKey: string;
  },
): string {
  if (params.suiteApp === "suite") {
    return "suite";
  }
  if (params.suiteApp === "fire") {
    return `fire:${params.fireTab}:${resolveFireSubTabKey(params)}`;
  }
  let activeSub: string = params.settingsSubTab;
  if (params.activeTab === "report") {
    activeSub = params.reportSubTab;
  } else if (params.activeTab === "manage") {
    activeSub = params.manageSubTab;
  }
  return `cashflow:${params.activeTab}:${activeSub}:${params.periodKey}:${params.hasDrillDown}`;
}
