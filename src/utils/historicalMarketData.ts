export interface HistoricalMarketYear {
  year: number;
  /** Nominal total return % for broad equities (S&P 500 composite benchmark) */
  equityPct: number;
  /** Nominal total return % for intermediate/long government & investment-grade bonds */
  bondPct: number;
  /** Nominal total return % for 3-month Treasury Bills / cash */
  cashPct: number;
  /** Annual CPI-U inflation % */
  inflationPct: number;
}

export interface NotableHistoricalEvent {
  startYear: number;
  label: string;
  shortLabel: string;
  summary: string;
}

export const NOTABLE_HISTORICAL_EVENTS: ReadonlyArray<NotableHistoricalEvent> = [
  {
    startYear: 1929,
    label: '1929 Great Depression',
    shortLabel: '1929',
    summary: 'Severe deflation and multi-year equity crash (-8.3%, -25.1%, -43.8%, -8.6%).',
  },
  {
    startYear: 1966,
    label: '1966 Stagflation Era',
    shortLabel: '1966',
    summary: '16 years of flat nominal equities combined with 1970s high inflation.',
  },
  {
    startYear: 1973,
    label: '1973 Oil Shock',
    shortLabel: '1973',
    summary: 'Back-to-back equity declines alongside 8.7% and 12.3% inflation spikes.',
  },
  {
    startYear: 2000,
    label: '2000 Dot-Com Lost Decade',
    shortLabel: '2000',
    summary: 'Three straight down equity years followed closely by the 2008 crash.',
  },
  {
    startYear: 2008,
    label: '2008 Global Financial Crisis',
    shortLabel: '2008',
    summary: 'Sharp -36.6% equity drawdown cushioned by high-quality government bonds.',
  },
];

/**
 * Historical annual nominal total returns & CPI inflation (1928–2024).
 * Equities: S&P 500 total return (incl. dividends)
 * Bonds: US Treasury / Aggregate Bond total return benchmark
 * Cash: 3-Month US Treasury Bill total return
 * Inflation: US CPI-U annual change (%)
 */
export const HISTORICAL_MARKET_YEARS: ReadonlyArray<HistoricalMarketYear> = [
  { year: 1928, equityPct: 43.81, bondPct: 0.84, cashPct: 3.08, inflationPct: -1.16 },
  { year: 1929, equityPct: -8.30, bondPct: 4.20, cashPct: 3.16, inflationPct: 0.58 },
  { year: 1930, equityPct: -25.12, bondPct: 4.54, cashPct: 4.55, inflationPct: -6.40 },
  { year: 1931, equityPct: -43.84, bondPct: -2.56, cashPct: 2.31, inflationPct: -9.32 },
  { year: 1932, equityPct: -8.64, bondPct: 8.79, cashPct: 1.07, inflationPct: -10.27 },
  { year: 1933, equityPct: 49.98, bondPct: 1.86, cashPct: 0.96, inflationPct: 0.76 },
  { year: 1934, equityPct: -1.19, bondPct: 7.96, cashPct: 0.30, inflationPct: 1.52 },
  { year: 1935, equityPct: 46.74, bondPct: 4.47, cashPct: 0.23, inflationPct: 2.99 },
  { year: 1936, equityPct: 31.94, bondPct: 5.02, cashPct: 0.15, inflationPct: 1.45 },
  { year: 1937, equityPct: -35.34, bondPct: 1.38, cashPct: 0.12, inflationPct: 2.86 },
  { year: 1938, equityPct: 29.28, bondPct: 4.21, cashPct: 0.11, inflationPct: -2.78 },
  { year: 1939, equityPct: -1.10, bondPct: 4.41, cashPct: 0.03, inflationPct: 0.00 },
  { year: 1940, equityPct: -10.67, bondPct: 5.40, cashPct: 0.04, inflationPct: 0.71 },
  { year: 1941, equityPct: -12.77, bondPct: -2.02, cashPct: 0.14, inflationPct: 9.93 },
  { year: 1942, equityPct: 19.17, bondPct: 2.29, cashPct: 0.34, inflationPct: 9.03 },
  { year: 1943, equityPct: 25.06, bondPct: 2.49, cashPct: 0.38, inflationPct: 2.96 },
  { year: 1944, equityPct: 19.03, bondPct: 2.58, cashPct: 0.38, inflationPct: 2.30 },
  { year: 1945, equityPct: 35.82, bondPct: 3.80, cashPct: 0.38, inflationPct: 2.25 },
  { year: 1946, equityPct: -8.43, bondPct: 3.13, cashPct: 0.38, inflationPct: 18.13 },
  { year: 1947, equityPct: 5.20, bondPct: 0.92, cashPct: 0.60, inflationPct: 8.84 },
  { year: 1948, equityPct: 5.70, bondPct: 1.95, cashPct: 1.05, inflationPct: 2.99 },
  { year: 1949, equityPct: 18.30, bondPct: 4.66, cashPct: 1.12, inflationPct: -2.07 },
  { year: 1950, equityPct: 30.81, bondPct: 0.43, cashPct: 1.20, inflationPct: 5.93 },
  { year: 1951, equityPct: 23.68, bondPct: -0.30, cashPct: 1.49, inflationPct: 6.00 },
  { year: 1952, equityPct: 18.15, bondPct: 2.27, cashPct: 1.66, inflationPct: 0.75 },
  { year: 1953, equityPct: -1.21, bondPct: 4.14, cashPct: 1.82, inflationPct: 0.75 },
  { year: 1954, equityPct: 52.56, bondPct: 3.29, cashPct: 0.86, inflationPct: -0.74 },
  { year: 1955, equityPct: 32.60, bondPct: -1.34, cashPct: 1.57, inflationPct: 0.37 },
  { year: 1956, equityPct: 7.44, bondPct: -2.26, cashPct: 2.46, inflationPct: 2.99 },
  { year: 1957, equityPct: -10.46, bondPct: 6.80, cashPct: 3.14, inflationPct: 2.90 },
  { year: 1958, equityPct: 43.72, bondPct: -2.10, cashPct: 1.54, inflationPct: 1.76 },
  { year: 1959, equityPct: 12.06, bondPct: -2.65, cashPct: 2.95, inflationPct: 1.73 },
  { year: 1960, equityPct: 0.34, bondPct: 11.64, cashPct: 2.66, inflationPct: 1.36 },
  { year: 1961, equityPct: 26.64, bondPct: 2.06, cashPct: 2.13, inflationPct: 0.67 },
  { year: 1962, equityPct: -8.81, bondPct: 5.69, cashPct: 2.73, inflationPct: 1.33 },
  { year: 1963, equityPct: 22.61, bondPct: 1.68, cashPct: 3.12, inflationPct: 1.64 },
  { year: 1964, equityPct: 16.42, bondPct: 3.73, cashPct: 3.54, inflationPct: 0.97 },
  { year: 1965, equityPct: 12.40, bondPct: 0.72, cashPct: 3.93, inflationPct: 1.92 },
  { year: 1966, equityPct: -9.97, bondPct: 2.91, cashPct: 4.76, inflationPct: 3.46 },
  { year: 1967, equityPct: 23.80, bondPct: -1.58, cashPct: 4.21, inflationPct: 3.04 },
  { year: 1968, equityPct: 10.81, bondPct: 3.27, cashPct: 5.21, inflationPct: 4.72 },
  { year: 1969, equityPct: -8.24, bondPct: -5.01, cashPct: 6.58, inflationPct: 6.20 },
  { year: 1970, equityPct: 3.56, bondPct: 16.75, cashPct: 6.53, inflationPct: 5.57 },
  { year: 1971, equityPct: 14.22, bondPct: 9.79, cashPct: 4.39, inflationPct: 3.27 },
  { year: 1972, equityPct: 18.76, bondPct: 2.82, cashPct: 3.84, inflationPct: 3.41 },
  { year: 1973, equityPct: -14.31, bondPct: 3.66, cashPct: 6.93, inflationPct: 8.71 },
  { year: 1974, equityPct: -25.90, bondPct: 1.99, cashPct: 8.00, inflationPct: 12.34 },
  { year: 1975, equityPct: 37.00, bondPct: 3.61, cashPct: 5.80, inflationPct: 6.94 },
  { year: 1976, equityPct: 23.83, bondPct: 15.98, cashPct: 5.08, inflationPct: 4.86 },
  { year: 1977, equityPct: -6.98, bondPct: 1.29, cashPct: 5.12, inflationPct: 6.70 },
  { year: 1978, equityPct: 6.51, bondPct: -0.78, cashPct: 7.18, inflationPct: 9.02 },
  { year: 1979, equityPct: 18.52, bondPct: 0.67, cashPct: 10.38, inflationPct: 13.29 },
  { year: 1980, equityPct: 31.74, bondPct: -2.99, cashPct: 11.24, inflationPct: 12.52 },
  { year: 1981, equityPct: -4.70, bondPct: 8.20, cashPct: 14.71, inflationPct: 8.92 },
  { year: 1982, equityPct: 20.42, bondPct: 32.81, cashPct: 10.54, inflationPct: 3.83 },
  { year: 1983, equityPct: 22.34, bondPct: 3.20, cashPct: 8.80, inflationPct: 3.79 },
  { year: 1984, equityPct: 6.15, bondPct: 13.73, cashPct: 9.85, inflationPct: 3.95 },
  { year: 1985, equityPct: 31.24, bondPct: 25.71, cashPct: 7.72, inflationPct: 3.80 },
  { year: 1986, equityPct: 18.49, bondPct: 24.28, cashPct: 6.16, inflationPct: 1.10 },
  { year: 1987, equityPct: 5.81, bondPct: -4.96, cashPct: 5.47, inflationPct: 4.43 },
  { year: 1988, equityPct: 16.54, bondPct: 8.22, cashPct: 6.35, inflationPct: 4.42 },
  { year: 1989, equityPct: 31.48, bondPct: 17.69, cashPct: 8.37, inflationPct: 4.65 },
  { year: 1990, equityPct: -3.06, bondPct: 6.24, cashPct: 7.81, inflationPct: 6.11 },
  { year: 1991, equityPct: 30.23, bondPct: 15.00, cashPct: 5.60, inflationPct: 3.06 },
  { year: 1992, equityPct: 7.49, bondPct: 9.36, cashPct: 3.51, inflationPct: 2.90 },
  { year: 1993, equityPct: 9.97, bondPct: 14.21, cashPct: 2.90, inflationPct: 2.75 },
  { year: 1994, equityPct: 1.33, bondPct: -8.04, cashPct: 3.90, inflationPct: 2.67 },
  { year: 1995, equityPct: 37.20, bondPct: 23.48, cashPct: 5.60, inflationPct: 2.54 },
  { year: 1996, equityPct: 22.68, bondPct: 1.43, cashPct: 5.21, inflationPct: 3.32 },
  { year: 1997, equityPct: 33.10, bondPct: 9.94, cashPct: 5.26, inflationPct: 1.70 },
  { year: 1998, equityPct: 28.34, bondPct: 14.92, cashPct: 4.86, inflationPct: 1.61 },
  { year: 1999, equityPct: 20.89, bondPct: -8.25, cashPct: 4.68, inflationPct: 2.68 },
  { year: 2000, equityPct: -9.03, bondPct: 16.66, cashPct: 5.89, inflationPct: 3.39 },
  { year: 2001, equityPct: -11.85, bondPct: 5.57, cashPct: 3.83, inflationPct: 1.55 },
  { year: 2002, equityPct: -21.97, bondPct: 15.12, cashPct: 1.65, inflationPct: 2.38 },
  { year: 2003, equityPct: 28.36, bondPct: 0.38, cashPct: 1.02, inflationPct: 1.88 },
  { year: 2004, equityPct: 10.74, bondPct: 4.49, cashPct: 1.20, inflationPct: 3.26 },
  { year: 2005, equityPct: 4.83, bondPct: 2.87, cashPct: 2.98, inflationPct: 3.42 },
  { year: 2006, equityPct: 15.61, bondPct: 1.96, cashPct: 4.80, inflationPct: 2.54 },
  { year: 2007, equityPct: 5.48, bondPct: 10.21, cashPct: 4.66, inflationPct: 4.08 },
  { year: 2008, equityPct: -36.55, bondPct: 20.10, cashPct: 1.60, inflationPct: 0.09 },
  { year: 2009, equityPct: 25.94, bondPct: -11.12, cashPct: 0.10, inflationPct: 2.72 },
  { year: 2010, equityPct: 14.82, bondPct: 8.46, cashPct: 0.12, inflationPct: 1.50 },
  { year: 2011, equityPct: 2.10, bondPct: 16.04, cashPct: 0.04, inflationPct: 2.96 },
  { year: 2012, equityPct: 15.89, bondPct: 2.97, cashPct: 0.06, inflationPct: 1.74 },
  { year: 2013, equityPct: 32.15, bondPct: -9.10, cashPct: 0.05, inflationPct: 1.50 },
  { year: 2014, equityPct: 13.52, bondPct: 10.75, cashPct: 0.03, inflationPct: 0.76 },
  { year: 2015, equityPct: 1.38, bondPct: 1.28, cashPct: 0.05, inflationPct: 0.73 },
  { year: 2016, equityPct: 11.77, bondPct: 0.69, cashPct: 0.32, inflationPct: 2.07 },
  { year: 2017, equityPct: 21.61, bondPct: 2.80, cashPct: 0.93, inflationPct: 2.11 },
  { year: 2018, equityPct: -4.23, bondPct: -0.02, cashPct: 1.94, inflationPct: 1.91 },
  { year: 2019, equityPct: 31.21, bondPct: 9.64, cashPct: 2.06, inflationPct: 2.29 },
  { year: 2020, equityPct: 18.02, bondPct: 11.33, cashPct: 0.45, inflationPct: 1.36 },
  { year: 2021, equityPct: 28.47, bondPct: -4.42, cashPct: 0.05, inflationPct: 7.04 },
  { year: 2022, equityPct: -18.04, bondPct: -17.83, cashPct: 1.46, inflationPct: 6.45 },
  { year: 2023, equityPct: 26.06, bondPct: 3.88, cashPct: 5.01, inflationPct: 3.35 },
  { year: 2024, equityPct: 24.88, bondPct: -1.64, cashPct: 5.18, inflationPct: 2.89 },
];
