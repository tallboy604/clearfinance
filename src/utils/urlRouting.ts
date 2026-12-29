import { DrillDownContext, FlowType } from '../types/finance';
import { clampMonthCount, isValidYearMonth, ReportPeriod, toYearMonth } from './dateRange';

export type SuiteApp = 'suite' | 'cashflow' | 'fire';
export type NavTab = 'report' | 'transactions' | 'settings';
export type FireNavTab =
  | 'projection'
  | 'portfolio'
  | 'income'
  | 'expenses'
  | 'people-accounts'
  | 'settings';
export type FireProjectionSubTab = 'overview' | 'basic' | 'montecarlo' | 'backtesting';
export type FirePortfolioSubTab = 'overview' | 'assets' | 'valuations';
export type FireIncomeSubTab = 'overview' | 'employment' | 'pensions' | 'windfalls';
export type FireExpenseSubTab = 'overview' | 'regular' | 'infrequent' | 'tax';
export type FirePeopleAccountsSubTab = 'people' | 'accounts';
export type FireSettingsSubTab = 'display' | 'storage' | 'about';

export type ReportSubTab =
  | 'overview'
  | 'category-month'
  | 'tag-month'
  | 'account-month'
  | 'comparison';
export type SettingsSubTab =
  | 'categories'
  | 'tags'
  | 'rules'
  | 'accounts'
  | 'display'
  | 'export'
  | 'storage'
  | 'about';

export type TxSortField = 'date' | 'description' | 'category' | 'amount' | 'account';

export interface TxUrlFilters {
  search?: string;
  flowFilter?: 'all' | FlowType | 'uncategorized' | 'duplicates' | 'excluded';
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
  compMode?: 'monthly' | 'annual';
  txFilters?: TxUrlFilters;
  drillDown?: DrillDownContext | null;
}

const APP_ROUTE_SUFFIX_RE =
  /\/(?:home|suite|fire(?:\/(?:projection(?:\/(?:overview|basic|table|schedule|modeling|montecarlo|backtesting|backtest|historical))?|checklist|portfolio(?:\/(?:overview|assets|valuations|asset-classes))?|income(?:\/(?:overview|employment|pensions|windfalls|people))?|expenses(?:\/(?:overview|regular|infrequent|tax))?|people-accounts(?:\/(?:people|accounts))?|settings(?:\/(?:display|storage|about|accounts))?))?|report(?:\/(?:overview|categories|category-month|tags|tag-month|accounts|account-month|comparison|yoy))?|transactions|tx|settings(?:\/(?:categories|tags|rules|accounts|display|export|storage|about))?)$/i;

const REDIRECT_ROUTE_PARAM = '__route';

/**
 * Normalizes a path string, removing trailing slashes.
 */
function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === '' || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, '') || '/';
}

/**
 * Normalizes a base/context path: '' at root, or '/subpath' with no trailing slash.
 */
function normalizeBasePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === '' || trimmed === '/' || trimmed === '.' || trimmed === './') return '';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, '');
}

/**
 * Infers the deployment context path from the initial browser pathname
 * before any history.replaceState / pushState rewrites occur.
 */
export function detectBasePathFromPathname(pathname: string): string {
  let clean = normalizePath(pathname);
  if (clean.toLowerCase().endsWith('/index.html')) {
    clean = normalizePath(clean.slice(0, -'/index.html'.length));
  }
  if (clean === '/') return '';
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

  if (typeof window === 'undefined' || !window.location) return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has(REDIRECT_ROUTE_PARAM)) return;

    const rawRoute = params.get(REDIRECT_ROUTE_PARAM) || '/';
    params.delete(REDIRECT_ROUTE_PARAM);

    let rootPath = normalizePath(window.location.pathname);
    if (rootPath.toLowerCase().endsWith('/index.html')) {
      rootPath = normalizePath(rootPath.slice(0, -'/index.html'.length));
    }
    const cleanBase = rootPath === '/' ? '' : normalizeBasePath(rootPath);
    cachedBasePath = cleanBase;

    const normalizedIntended = rawRoute.startsWith('/') ? rawRoute : `/${rawRoute}`;
    const qIdx = normalizedIntended.indexOf('?');
    const routePath =
      qIdx >= 0
        ? normalizePath(normalizedIntended.slice(0, qIdx))
        : normalizePath(normalizedIntended);
    const routeSearch = qIdx >= 0 ? normalizedIntended.slice(qIdx + 1) : '';

    const mergedParams = new URLSearchParams(routeSearch);
    params.forEach((value, key) => {
      if (!mergedParams.has(key)) mergedParams.set(key, value);
    });
    const mergedQuery = mergedParams.toString();
    const targetPath = routePath === '/' ? `${cleanBase || ''}/` : `${cleanBase}${routePath}`;
    const targetUrl =
      targetPath + (mergedQuery ? `?${mergedQuery}` : '') + (window.location.hash || '');

    window.history.replaceState(null, '', targetUrl);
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
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.BASE_URL ?? '')
      : '';
  if (configuredBase.startsWith('/') && configuredBase !== '/') {
    cachedBasePath = normalizeBasePath(configuredBase);
    return cachedBasePath;
  }

  if (typeof window !== 'undefined' && window.location) {
    cachedBasePath = detectBasePathFromPathname(window.location.pathname);
    return cachedBasePath;
  }

  return '';
}

/**
 * Strips the deployment context path prefix from a pathname so route parsing sees app-relative paths.
 */
export function stripBasePath(pathname: string, basePath: string): string {
  const normalized = normalizePath(pathname);
  const cleanBase = normalizeBasePath(basePath);
  if (!cleanBase) return normalized;
  if (normalized === cleanBase) return '/';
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
  const clean = relativePath.replace(/^\.?\//, '');
  const base = getBasePath();
  return `${base}/${clean}`;
}

/**
 * Extracts pathname and search params either from HTML5 location or hash fallback.
 */
function getEffectiveLocation(loc: Location = window.location, basePath?: string): {
  pathname: string;
  searchParams: URLSearchParams;
} {
  restoreRedirectedRoute();
  const resolvedBase = basePath !== undefined ? normalizeBasePath(basePath) : getBasePath();
  const rawSearch = new URLSearchParams(loc.search);
  const redirectedRoute = rawSearch.get(REDIRECT_ROUTE_PARAM);
  if (redirectedRoute) {
    const normalizedIntended = redirectedRoute.startsWith('/')
      ? redirectedRoute
      : `/${redirectedRoute}`;
    const qIdx = normalizedIntended.indexOf('?');
    return {
      pathname:
        qIdx >= 0
          ? normalizePath(normalizedIntended.slice(0, qIdx))
          : normalizePath(normalizedIntended),
      searchParams: new URLSearchParams(qIdx >= 0 ? normalizedIntended.slice(qIdx + 1) : ''),
    };
  }

  const strippedPathname = stripBasePath(loc.pathname, resolvedBase);
  const hash = loc.hash ? loc.hash.replace(/^#/, '') : '';

  // If hash looks like a path (e.g. #/transactions?q=abc or #transactions?q=abc)
  if (hash.startsWith('/') || (strippedPathname === '/' && hash.length > 0)) {
    const hashNormalized = hash.startsWith('/') ? hash : '/' + hash;
    const qIndex = hashNormalized.indexOf('?');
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

  return {
    pathname: strippedPathname,
    searchParams: rawSearch,
  };
}

/**
 * Parses current URL into structured application state.
 */
export function parseUrlState(loc?: Location, basePath?: string): AppUrlState {
  const { pathname, searchParams } = getEffectiveLocation(loc, basePath);

  let suiteApp: SuiteApp = 'cashflow';
  let activeTab: NavTab = 'report';
  let reportSubTab: ReportSubTab = 'overview';
  let settingsSubTab: SettingsSubTab = 'categories';
  let fireTab: FireNavTab = 'projection';
  let fireProjectionSubTab: FireProjectionSubTab = 'overview';
  let firePortfolioSubTab: FirePortfolioSubTab = 'overview';
  let fireIncomeSubTab: FireIncomeSubTab = 'overview';
  let fireExpenseSubTab: FireExpenseSubTab = 'overview';
  let firePeopleAccountsSubTab: FirePeopleAccountsSubTab = 'people';
  let fireSettingsSubTab: FireSettingsSubTab = 'display';

  const segments = pathname.split('/').filter(Boolean);
  const primary = segments[0]?.toLowerCase() || '';
  const secondary = segments[1]?.toLowerCase() || '';
  const tertiary = segments[2]?.toLowerCase() || '';

  if (primary === '' || primary === 'home' || primary === 'suite') {
    suiteApp = 'suite';
  } else if (primary === 'fire') {
    suiteApp = 'fire';
    if (secondary === 'portfolio') {
      fireTab = 'portfolio';
      if (['overview', 'assets', 'valuations'].includes(tertiary)) {
        firePortfolioSubTab = tertiary as FirePortfolioSubTab;
      } else if (tertiary === 'asset-classes') {
        firePortfolioSubTab = 'assets';
      }
    } else if (secondary === 'income') {
      if (tertiary === 'people') {
        fireTab = 'people-accounts';
        firePeopleAccountsSubTab = 'people';
      } else {
        fireTab = 'income';
        if (['overview', 'employment', 'pensions', 'windfalls'].includes(tertiary)) {
          fireIncomeSubTab = tertiary as FireIncomeSubTab;
        }
      }
    } else if (secondary === 'expenses') {
      fireTab = 'expenses';
      if (['overview', 'regular', 'infrequent', 'tax'].includes(tertiary)) {
        fireExpenseSubTab = tertiary as FireExpenseSubTab;
      }
    } else if (secondary === 'people-accounts') {
      fireTab = 'people-accounts';
      firePeopleAccountsSubTab = 'people';
    } else if (secondary === 'settings') {
      if (tertiary === 'accounts') {
        fireTab = 'portfolio';
      } else {
        fireTab = 'settings';
        if (['display', 'storage', 'about'].includes(tertiary)) {
          fireSettingsSubTab = tertiary as FireSettingsSubTab;
        }
      }
    } else {
      fireTab = 'projection';
      if (secondary === 'projection') {
        if (tertiary === 'basic' || tertiary === 'table' || tertiary === 'schedule') {
          fireProjectionSubTab = 'basic';
        } else if (tertiary === 'montecarlo' || tertiary === 'modeling') {
          fireProjectionSubTab = 'montecarlo';
        } else if (
          tertiary === 'backtesting' ||
          tertiary === 'backtest' ||
          tertiary === 'historical'
        ) {
          fireProjectionSubTab = 'backtesting';
        }
      }
    }
  } else if (primary === 'transactions' || primary === 'tx') {
    activeTab = 'transactions';
  } else if (primary === 'settings') {
    activeTab = 'settings';
    if (['categories', 'tags', 'rules', 'accounts', 'display', 'export', 'storage', 'about'].includes(secondary)) {
      settingsSubTab = secondary as SettingsSubTab;
    }
  } else {
    // Default to report tab
    activeTab = 'report';
    if (secondary === 'categories' || secondary === 'category-month') {
      reportSubTab = 'category-month';
    } else if (secondary === 'tags' || secondary === 'tag-month') {
      reportSubTab = 'tag-month';
    } else if (secondary === 'accounts' || secondary === 'account-month') {
      reportSubTab = 'account-month';
    } else if (secondary === 'comparison' || secondary === 'yoy') {
      reportSubTab = 'comparison';
    } else {
      reportSubTab = 'overview';
    }
  }

  // Parse report parameters
  const reportYearParam = searchParams.get('year');
  const parsedReportYear = reportYearParam ? parseInt(reportYearParam, 10) : undefined;
  const reportYear = Number.isFinite(parsedReportYear) ? parsedReportYear : undefined;

  let reportPeriod: ReportPeriod | undefined;
  if (activeTab === 'report' && reportSubTab !== 'comparison') {
    const fromParam = searchParams.get('from');
    if (fromParam && isValidYearMonth(fromParam)) {
      const monthsParam = searchParams.get('months');
      const parsedMonths = monthsParam ? parseInt(monthsParam, 10) : 12;
      reportPeriod = {
        startYm: fromParam,
        monthCount: clampMonthCount(Number.isFinite(parsedMonths) ? parsedMonths : 12),
      };
    }
  }

  const compYearParam = searchParams.get('compYear') || searchParams.get('comparisonYear');
  const parsedCompYear = compYearParam ? parseInt(compYearParam, 10) : undefined;
  const compYear = Number.isFinite(parsedCompYear) ? parsedCompYear : undefined;

  const modeParam = searchParams.get('mode');
  const compMode = modeParam === 'annual' || modeParam === 'monthly' ? modeParam : undefined;

  // Parse transactions filters
  const txFilters: TxUrlFilters = {};
  if (searchParams.has('q')) txFilters.search = searchParams.get('q') || '';
  if (searchParams.has('flow')) {
    const flow = searchParams.get('flow');
    if (
      flow === 'all' ||
      flow === 'income' ||
      flow === 'expense' ||
      flow === 'uncategorized' ||
      flow === 'duplicates' ||
      flow === 'excluded'
    ) {
      txFilters.flowFilter = flow;
    }
  }
  if (searchParams.has('cat')) txFilters.categoryFilter = searchParams.get('cat') || '__ALL__';
  if (searchParams.has('tag')) txFilters.tagFilter = searchParams.get('tag') || '__ALL__';

  if (activeTab === 'transactions') {
    const hasFrom = searchParams.has('from');
    const hasTo = searchParams.has('to');
    if (hasFrom) {
      const fromVal = searchParams.get('from') || '';
      if (fromVal === 'all') {
        txFilters.startYm = '';
      } else if (isValidYearMonth(fromVal)) {
        txFilters.startYm = fromVal;
      }
    }
    if (hasTo) {
      const toVal = searchParams.get('to') || '';
      if (toVal === 'all') {
        txFilters.endYm = '';
      } else if (isValidYearMonth(toVal)) {
        txFilters.endYm = toVal;
      }
    }
    // Convert legacy txYear/txMonth bookmarks when explicit from/to are absent
    if (!hasFrom && !hasTo && (searchParams.has('txYear') || searchParams.has('txMonth'))) {
      const legacyYearRaw = searchParams.get('txYear') || 'all';
      const legacyMonthRaw = searchParams.get('txMonth') || 'all';
      const legacyYear = parseInt(legacyYearRaw, 10);
      const legacyMonth = parseInt(legacyMonthRaw, 10);
      if (Number.isFinite(legacyYear) && legacyYear >= 1900 && legacyYear <= 2200) {
        if (Number.isFinite(legacyMonth) && legacyMonth >= 0 && legacyMonth <= 11) {
          const ym = toYearMonth(legacyYear, legacyMonth);
          txFilters.startYm = ym;
          txFilters.endYm = ym;
        } else {
          txFilters.startYm = toYearMonth(legacyYear, 0);
          txFilters.endYm = toYearMonth(legacyYear, 11);
        }
      }
    }
  }
  if (searchParams.has('acct')) txFilters.accountFilter = searchParams.get('acct') || 'all';
  if (activeTab === 'transactions') {
    const minAmtRaw = searchParams.get('minAmt')?.trim() ?? '';
    if (minAmtRaw !== '') {
      const parsedMin = Number(minAmtRaw);
      if (Number.isFinite(parsedMin) && parsedMin >= 0) {
        txFilters.minAmount = minAmtRaw;
      }
    }
    const maxAmtRaw = searchParams.get('maxAmt')?.trim() ?? '';
    if (maxAmtRaw !== '') {
      const parsedMax = Number(maxAmtRaw);
      if (Number.isFinite(parsedMax) && parsedMax >= 0) {
        txFilters.maxAmount = maxAmtRaw;
      }
    }
  }
  if (searchParams.has('sort')) {
    const sort = searchParams.get('sort');
    if (sort === 'date' || sort === 'description' || sort === 'category' || sort === 'amount' || sort === 'account') {
      txFilters.sortField = sort;
    }
  }
  if (searchParams.has('dir')) {
    txFilters.sortAsc = searchParams.get('dir') === 'asc';
  }
  if (searchParams.has('page')) {
    const pageNum = parseInt(searchParams.get('page') || '1', 10);
    if (Number.isFinite(pageNum) && pageNum >= 1) {
      txFilters.page = pageNum;
    }
  }

  // Parse drill-down state if present in URL
  let drillDown: DrillDownContext | null = null;
  const hasDrill = searchParams.has('drill') || searchParams.has('drillTitle');
  if (hasDrill) {
    const drillTitle = searchParams.get('drillTitle') || 'Transactions';
    const drillSub = searchParams.get('drillSub') || '';
    const drillYearStr = searchParams.get('drillYear');
    const drillMonthStr = searchParams.get('drillMonth');
    const drillMonthsStr = searchParams.get('drillMonths');
    const drillStartYmStr = searchParams.get('drillStartYm');
    const drillEndYmStr = searchParams.get('drillEndYm');
    const drillYmsStr = searchParams.get('drillYms');
    const drillCat = searchParams.get('drillCat');
    const drillCatsStr = searchParams.get('drillCats');
    const drillTag = searchParams.get('drillTag');
    const drillTagsStr = searchParams.get('drillTags');
    const drillFlow = searchParams.get('drillFlow');
    const drillAcct = searchParams.get('drillAcct');

    const parsedDrillYms = drillYmsStr
      ? drillYmsStr.split(',').filter((ym) => isValidYearMonth(ym))
      : undefined;

    drillDown = {
      title: drillTitle,
      subtitle: drillSub,
      year: drillYearStr ? (drillYearStr === 'all' ? 'all' : parseInt(drillYearStr, 10)) : undefined,
      month: drillMonthStr ? parseInt(drillMonthStr, 10) : null,
      months: drillMonthsStr ? drillMonthsStr.split(',').map((n) => parseInt(n, 10)).filter((n) => !isNaN(n)) : undefined,
      startYm: drillStartYmStr && isValidYearMonth(drillStartYmStr) ? drillStartYmStr : undefined,
      endYm: drillEndYmStr && isValidYearMonth(drillEndYmStr) ? drillEndYmStr : undefined,
      yms: parsedDrillYms && parsedDrillYms.length > 0 ? parsedDrillYms : undefined,
      categoryId: drillCat ? (drillCat as string) : null,
      categoryIds: drillCatsStr ? drillCatsStr.split(',') : undefined,
      tagId: drillTag ? (drillTag as string) : null,
      tagIds: drillTagsStr ? drillTagsStr.split(',') : undefined,
      includeChildren: searchParams.get('drillChildren') === '1',
      flowType: drillFlow ? (drillFlow as FlowType | 'all') : undefined,
      account: drillAcct ? (drillAcct as string) : null,
      includeExcluded: searchParams.get('drillExcluded') === '1',
      amountSign: (searchParams.get('drillSign') as 'positive' | 'negative') || undefined,
    };
  }

  return {
    suiteApp,
    activeTab,
    reportSubTab,
    settingsSubTab,
    fireTab,
    fireProjectionSubTab,
    firePortfolioSubTab,
    fireIncomeSubTab,
    fireExpenseSubTab,
    firePeopleAccountsSubTab,
    fireSettingsSubTab,
    reportYear,
    reportPeriod,
    compYear,
    compMode,
    txFilters,
    drillDown,
  };
}

/**
 * Builds the canonical URL pathname (preserving the deployment context path) and query string from app state.
 */
export function buildUrl(state: AppUrlState, basePath?: string): string {
  const resolvedBase = basePath !== undefined ? normalizeBasePath(basePath) : getBasePath();
  let path = '/';
  const params = new URLSearchParams();

  // Tab & Subtab routing
  if (state.suiteApp === 'suite') {
    path = '/';
  } else if (state.suiteApp === 'fire') {
    const fTab = state.fireTab || 'projection';
    if (fTab === 'projection') {
      path = `/fire/projection/${state.fireProjectionSubTab || 'overview'}`;
    } else if (fTab === 'portfolio') {
      path = `/fire/portfolio/${state.firePortfolioSubTab || 'overview'}`;
    } else if (fTab === 'settings') {
      path = `/fire/settings/${state.fireSettingsSubTab || 'display'}`;
    } else if (fTab === 'income') {
      path = `/fire/income/${state.fireIncomeSubTab || 'overview'}`;
    } else if (fTab === 'expenses') {
      path = `/fire/expenses/${state.fireExpenseSubTab || 'overview'}`;
    } else if (fTab === 'people-accounts') {
      path = `/fire/people-accounts/people`;
    } else {
      path = `/fire/${fTab}`;
    }
  } else if (state.activeTab === 'transactions') {
    path = '/transactions';
    const filters = state.txFilters;
    if (filters) {
      if (filters.search && filters.search.trim()) params.set('q', filters.search.trim());
      if (filters.flowFilter && filters.flowFilter !== 'all') params.set('flow', filters.flowFilter);
      if (filters.categoryFilter && filters.categoryFilter !== '__ALL__') params.set('cat', filters.categoryFilter);
      if (filters.tagFilter && filters.tagFilter !== '__ALL__') params.set('tag', filters.tagFilter);
      if (filters.startYm === '') {
        params.set('from', 'all');
      } else if (filters.startYm) {
        params.set('from', filters.startYm);
      }
      if (filters.endYm === '') {
        params.set('to', 'all');
      } else if (filters.endYm) {
        params.set('to', filters.endYm);
      }
      if (filters.accountFilter && filters.accountFilter !== 'all') params.set('acct', filters.accountFilter);
      if (filters.minAmount && filters.minAmount.trim() !== '') params.set('minAmt', filters.minAmount.trim());
      if (filters.maxAmount && filters.maxAmount.trim() !== '') params.set('maxAmt', filters.maxAmount.trim());
      if (filters.sortField && filters.sortField !== 'date') params.set('sort', filters.sortField);
      if (filters.sortAsc) params.set('dir', 'asc');
      if (filters.page && filters.page > 1) params.set('page', String(filters.page));
    }
  } else if (state.activeTab === 'settings') {
    path = `/settings/${state.settingsSubTab || 'categories'}`;
  } else {
    // Report tab
    const sub = state.reportSubTab || 'overview';
    switch (sub) {
      case 'category-month':
        path = '/report/categories';
        break;
      case 'tag-month':
        path = '/report/tags';
        break;
      case 'account-month':
        path = '/report/accounts';
        break;
      case 'comparison':
        path = '/report/comparison';
        break;
      case 'overview':
      default:
        path = '/report/overview';
        break;
    }

    if (sub === 'comparison') {
      if (state.reportYear) {
        params.set('year', String(state.reportYear));
      }
      if (state.compYear) {
        params.set('compYear', String(state.compYear));
      }
      if (state.compMode && state.compMode !== 'monthly') {
        params.set('mode', state.compMode);
      }
    } else if (state.reportPeriod) {
      params.set('from', state.reportPeriod.startYm);
      params.set('months', String(clampMonthCount(state.reportPeriod.monthCount)));
    } else if (state.reportYear) {
      params.set('year', String(state.reportYear));
    }
  }

  // Serialize drilldown context if active
  if (state.drillDown) {
    params.set('drill', '1');
    if (state.drillDown.title) params.set('drillTitle', state.drillDown.title);
    if (state.drillDown.subtitle) params.set('drillSub', state.drillDown.subtitle);
    if (state.drillDown.year !== undefined) params.set('drillYear', String(state.drillDown.year));
    if (state.drillDown.month !== null && state.drillDown.month !== undefined) {
      params.set('drillMonth', String(state.drillDown.month));
    }
    if (state.drillDown.months && state.drillDown.months.length > 0) {
      params.set('drillMonths', state.drillDown.months.join(','));
    }
    if (state.drillDown.startYm) params.set('drillStartYm', state.drillDown.startYm);
    if (state.drillDown.endYm) params.set('drillEndYm', state.drillDown.endYm);
    if (state.drillDown.yms && state.drillDown.yms.length > 0) {
      params.set('drillYms', state.drillDown.yms.join(','));
    }
    if (state.drillDown.categoryId) params.set('drillCat', state.drillDown.categoryId);
    if (state.drillDown.categoryIds && state.drillDown.categoryIds.length > 0) {
      params.set('drillCats', state.drillDown.categoryIds.join(','));
    }
    if (state.drillDown.tagId) params.set('drillTag', state.drillDown.tagId);
    if (state.drillDown.tagIds && state.drillDown.tagIds.length > 0) {
      params.set('drillTags', state.drillDown.tagIds.join(','));
    }
    if (state.drillDown.includeChildren) params.set('drillChildren', '1');
    if (state.drillDown.flowType && state.drillDown.flowType !== 'all') {
      params.set('drillFlow', state.drillDown.flowType);
    }
    if (state.drillDown.account) params.set('drillAcct', state.drillDown.account);
    if (state.drillDown.includeExcluded) params.set('drillExcluded', '1');
    if (state.drillDown.amountSign) params.set('drillSign', state.drillDown.amountSign);
  }

  const fullPath = resolvedBase ? `${resolvedBase}${path}` : path;
  const queryString = params.toString();
  return queryString ? `${fullPath}?${queryString}` : fullPath;
}

/**
 * Updates browser URL safely using pushState or replaceState,
 * preserving the deployment context path and falling back to hash if pushState is sandboxed.
 */
export function updateBrowserUrl(targetUrl: string, replace = false): void {
  const base = getBasePath();
  const safeTarget =
    base && targetUrl.startsWith('/') && targetUrl !== base && !targetUrl.startsWith(`${base}/`)
      ? `${base}${targetUrl}`
      : targetUrl;

  try {
    const currentPath = window.location.pathname;
    const currentSearch = window.location.search;
    const currentUrl = currentPath + currentSearch;

    if (currentUrl === safeTarget) return;

    if (replace) {
      window.history.replaceState(null, '', safeTarget);
    } else {
      window.history.pushState(null, '', safeTarget);
    }
  } catch {
    try {
      const hashPath = base ? stripBasePath(safeTarget.split('?')[0], base) : safeTarget.split('?')[0];
      const qIdx = safeTarget.indexOf('?');
      const hashTarget = qIdx >= 0 ? `${hashPath}${safeTarget.slice(qIdx)}` : hashPath;
      const desiredHash = '#' + hashTarget;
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
}

export interface DocumentTitleParams {
  suiteApp: SuiteApp;
  activeTab: NavTab;
  reportSubTab: ReportSubTab;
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
    basic: 'Basic Schedule',
    montecarlo: 'Monte Carlo',
    backtesting: 'Back Testing',
    overview: 'Overview',
  },
  portfolio: {
    assets: 'Assets',
    valuations: 'Valuations',
    overview: 'Overview',
  },
  income: {
    employment: 'Employment',
    pensions: 'Pensions',
    windfalls: 'Windfalls',
    overview: 'Overview',
  },
  expenses: {
    regular: 'Regular Annual',
    infrequent: 'Infrequent',
    tax: 'Income Tax',
    overview: 'Overview',
  },
  'people-accounts': {
    accounts: 'Accounts',
    people: 'People',
  },
  settings: {
    storage: 'Storage',
    about: 'About',
    display: 'Display',
  },
};

const FIRE_TAB_LABELS: Record<FireNavTab, string> = {
  projection: 'Future Forecast',
  portfolio: 'Portfolio',
  income: 'Income',
  expenses: 'Expenses',
  'people-accounts': 'People & Accounts',
  settings: 'Settings',
};

const CASHFLOW_SETTINGS_LABELS: Record<SettingsSubTab, string> = {
  categories: 'Categories',
  tags: 'Tags',
  rules: 'Rules',
  accounts: 'Accounts',
  export: 'Export',
  storage: 'Storage',
  about: 'About',
  display: 'Display',
};

const CASHFLOW_REPORT_LABELS: Record<ReportSubTab, string> = {
  'category-month': 'By Category',
  'tag-month': 'By Tag',
  'account-month': 'By Account',
  comparison: 'Year Comparison',
  overview: 'Overview',
};

/**
 * Formats the browser document title for analytics and tab clarity across the suite.
 */
export function buildAppDocumentTitle(params: DocumentTitleParams): string {
  if (params.suiteApp === 'suite') {
    return 'ClearFinance — Personal Cashflow & Financial Independence Suite';
  }

  if (params.suiteApp === 'fire') {
    const subKey =
      params.fireTab === 'projection'
        ? params.fireProjectionSubTab
        : params.fireTab === 'portfolio'
        ? params.firePortfolioSubTab
        : params.fireTab === 'income'
        ? params.fireIncomeSubTab
        : params.fireTab === 'expenses'
        ? params.fireExpenseSubTab
        : params.fireTab === 'people-accounts'
        ? params.firePeopleAccountsSubTab
        : params.fireSettingsSubTab;
    const subLabel =
      FIRE_SUBTAB_TITLES[params.fireTab]?.[subKey] ??
      FIRE_SUBTAB_TITLES[params.fireTab]?.overview ??
      'Overview';
    return `${FIRE_TAB_LABELS[params.fireTab]} · ${subLabel} — ClearFIRE | ClearFinance`;
  }

  let cashflowSectionTitle: string;
  if (params.activeTab === 'transactions') {
    cashflowSectionTitle = 'Transactions';
  } else if (params.activeTab === 'settings') {
    cashflowSectionTitle = `Settings · ${CASHFLOW_SETTINGS_LABELS[params.settingsSubTab] ?? 'Display'}`;
  } else {
    const reportLabel = CASHFLOW_REPORT_LABELS[params.reportSubTab] ?? 'Overview';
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
  params: Omit<DocumentTitleParams, 'hasDrillDown'> & {
    hasDrillDown: boolean;
    periodKey: string;
  }
): string {
  if (params.suiteApp === 'suite') {
    return 'suite';
  }
  if (params.suiteApp === 'fire') {
    const subTab =
      params.fireTab === 'projection'
        ? params.fireProjectionSubTab
        : params.fireTab === 'portfolio'
        ? params.firePortfolioSubTab
        : params.fireTab === 'settings'
        ? params.fireSettingsSubTab
        : params.fireTab === 'income'
        ? params.fireIncomeSubTab
        : params.fireTab === 'expenses'
        ? params.fireExpenseSubTab
        : params.fireTab === 'people-accounts'
        ? params.firePeopleAccountsSubTab
        : '';
    return `fire:${params.fireTab}:${subTab}`;
  }
  const activeSub =
    params.activeTab === 'report' ? params.reportSubTab : params.settingsSubTab;
  return `cashflow:${params.activeTab}:${activeSub}:${params.periodKey}:${params.hasDrillDown}`;
}

