import * as XLSX from "xlsx";
import type {
  CategorizationRule,
  Category,
  ParsedImportRow,
  Transaction,
  TransactionSource,
} from "../types/finance";
import {
  matchTransactionAgainstPreparedRules,
  prepareRules,
} from "./categorizer";
import { generateId } from "./defaults";

export interface ImportProgress {
  phase: string;
  processed: number;
  total: number;
  percent: number;
}

export type ImportProgressCallback = (progress: ImportProgress) => void;

export const yieldToMain = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

export const SLICE_BUDGET_MS = 14;

export function throwIfAborted(
  signal?: AbortSignal,
  message = "Import cancelled",
): void {
  if (signal?.aborted) {
    throw new DOMException(message, "AbortError");
  }
}

export interface CsvParseResult {
  format: "wealthsimple" | "generic";
  headers: string[];
  rawRows: string[][];
  detectedMapping: CsvColumnMapping;
}

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountCol: number; // -1 if using debit/credit split
  debitCol: number; // -1 if using signed amountCol
  creditCol: number; // -1 if using signed amountCol
  typeCol: number; // optional (e.g. WealthSimple 'transaction' column)
  invertSign: boolean;
}

interface CsvScanState {
  rows: string[][];
  currentRow: string[];
  currentField: string;
  inQuotes: boolean;
}

function createCsvScanState(): CsvScanState {
  return {
    rows: [],
    currentRow: [],
    currentField: "",
    inQuotes: false,
  };
}

function commitCsvRow(state: CsvScanState): void {
  state.currentRow.push(state.currentField.trim());
  if (state.currentRow.some((cell) => cell !== "")) {
    state.rows.push(state.currentRow);
  }
  state.currentRow = [];
  state.currentField = "";
}

function stepCsvChar(
  char: string,
  next: string | undefined,
  state: CsvScanState,
): number {
  if (state.inQuotes) {
    if (char === '"' && next === '"') {
      state.currentField += '"';
      return 2;
    }
    if (char === '"') state.inQuotes = false;
    else state.currentField += char;
    return 1;
  }

  if (char === '"') {
    state.inQuotes = true;
    return 1;
  }
  if (char === ",") {
    state.currentRow.push(state.currentField.trim());
    state.currentField = "";
    return 1;
  }
  if (char === "\r" && next === "\n") {
    commitCsvRow(state);
    return 2;
  }
  if (char === "\n" || char === "\r") {
    commitCsvRow(state);
    return 1;
  }
  state.currentField += char;
  return 1;
}

function consumeCsvSlice(
  normalized: string,
  startIdx: number,
  endIdx: number,
  state: CsvScanState,
): number {
  let i = startIdx;
  while (i < endIdx) {
    i += stepCsvChar(normalized[i], normalized[i + 1], state);
  }
  return i;
}

function finalizeCsvScanState(state: CsvScanState): string[][] {
  state.currentRow.push(state.currentField.trim());
  if (state.currentRow.some((cell) => cell !== "")) {
    state.rows.push(state.currentRow);
  }
  return state.rows;
}

/**
 * RFC-4180 compliant CSV parser handling quoted commas, quotes, and CRLF/LF
 */
export function parseCsvMatrix(text: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM
  const state = createCsvScanState();
  consumeCsvSlice(normalized, 0, normalized.length, state);
  return finalizeCsvScanState(state);
}

/**
 * Chunked non-blocking CSV matrix parser for large files
 */
export async function parseCsvMatrixAsync(
  text: string,
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
): Promise<string[][]> {
  const normalized = text.replace(/^\uFEFF/, "");
  const len = normalized.length;
  const state = createCsvScanState();
  let sliceStart = performance.now();

  onProgress?.({
    phase: "Reading CSV structure…",
    processed: 0,
    total: len,
    percent: 0,
  });

  const CHUNK_CHARS = 8192;
  let i = 0;
  while (i < len) {
    i = consumeCsvSlice(normalized, i, Math.min(len, i + CHUNK_CHARS), state);
    if (i < len) {
      throwIfAborted(signal);
      if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        onProgress?.({
          phase: "Reading CSV structure…",
          processed: i,
          total: len,
          percent: Math.min(45, Math.round((i / len) * 45)),
        });
        await yieldToMain();
        throwIfAborted(signal);
        sliceStart = performance.now();
      }
    }
  }

  return finalizeCsvScanState(state);
}

function analyzeCsvMatrix(matrix: string[][], label = "CSV"): CsvParseResult {
  if (matrix.length < 2) {
    throw new Error(`${label} file appears empty or has no transaction rows.`);
  }

  const headers = matrix[0];
  const rawRows = matrix.slice(1);
  const lower = headers.map((h) => h.toLowerCase().trim());

  const wsDateIdx = lower.findIndex(
    (h) => h === "date" || h === "transaction_date" || h === "transaction date",
  );
  const wsTxIdx = lower.findIndex(
    (h) => h === "transaction" || h === "transaction type" || h === "type",
  );
  const wsDescIdx = lower.findIndex(
    (h) =>
      h === "description" ||
      h === "merchant" ||
      h === "details" ||
      h === "memo" ||
      h === "payee",
  );
  const wsAmtIdx = lower.findIndex((h) => h === "amount" || h === "value");

  const isWealthSimple =
    wsDateIdx !== -1 &&
    wsDescIdx !== -1 &&
    wsAmtIdx !== -1 &&
    (wsTxIdx !== -1 || lower.includes("balance") || lower.includes("currency"));

  if (isWealthSimple) {
    return {
      format: "wealthsimple",
      headers,
      rawRows,
      detectedMapping: {
        dateCol: wsDateIdx,
        descriptionCol: wsDescIdx,
        amountCol: wsAmtIdx,
        debitCol: -1,
        creditCol: -1,
        typeCol: wsTxIdx,
        invertSign: false,
      },
    };
  }

  const dateCol = lower.findIndex((h) => /date|posted/.test(h));
  const descriptionCol = lower.findIndex((h) =>
    /desc|merchant|payee|name|memo|particular|narrative/.test(h),
  );
  const amountCol = lower.findIndex((h) => /^amount$|cad|usd|total/.test(h));
  const debitCol = lower.findIndex((h) =>
    /debit|withdrawal|outflow|spent|charge/.test(h),
  );
  const creditCol = lower.findIndex((h) =>
    /credit|deposit|inflow|payment/.test(h),
  );
  const typeCol = lower.findIndex((h) => /type|transaction/.test(h));

  return {
    format: "generic",
    headers,
    rawRows,
    detectedMapping: {
      dateCol: dateCol !== -1 ? dateCol : 0,
      descriptionCol:
        descriptionCol !== -1
          ? descriptionCol
          : Math.min(1, headers.length - 1),
      amountCol:
        debitCol !== -1 && creditCol !== -1
          ? -1
          : amountCol !== -1
            ? amountCol
            : Math.min(2, headers.length - 1),
      debitCol,
      creditCol,
      typeCol,
      invertSign: false,
    },
  };
}

export function detectCsvStructure(text: string): CsvParseResult {
  return analyzeCsvMatrix(parseCsvMatrix(text));
}

export async function detectCsvStructureAsync(
  text: string,
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
): Promise<CsvParseResult> {
  const matrix = await parseCsvMatrixAsync(text, onProgress, signal);
  return analyzeCsvMatrix(matrix, "CSV");
}

function formatXlsxCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  return String(value).trim();
}

export async function detectXlsxStructureAsync(
  buffer: ArrayBuffer,
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
): Promise<CsvParseResult> {
  onProgress?.({
    phase: "Reading Excel workbook…",
    processed: 0,
    total: 100,
    percent: 10,
  });
  await yieldToMain();
  throwIfAborted(signal);

  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("Excel file contains no worksheets.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    throw new Error("Unable to read the first worksheet in this Excel file.");
  }

  onProgress?.({
    phase: `Extracting rows from "${firstSheetName}"…`,
    processed: 50,
    total: 100,
    percent: 25,
  });
  await yieldToMain();
  throwIfAborted(signal);

  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
    blankrows: false,
  });

  const matrix: string[][] = [];
  for (let i = 0; i < rawMatrix.length; i += 1) {
    const rawRow = rawMatrix[i];
    if (!Array.isArray(rawRow)) continue;
    const row = rawRow.map(formatXlsxCellValue);
    if (row.some((cell) => cell !== "")) {
      matrix.push(row);
    }
  }

  onProgress?.({
    phase: "Analyzing spreadsheet columns…",
    processed: 90,
    total: 100,
    percent: 42,
  });

  return analyzeCsvMatrix(matrix, "Excel");
}

export function normalizeDateString(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // YYYYMMDD (OFX / QFX)
  const compactMatch = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (compactMatch) {
    const [, y, m, d] = compactMatch;
    return `${y}-${m}-${d}`;
  }

  // MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = slashMatch[3];
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // Fallback JS Date parse (e.g., "Nov 14, 2026")
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return null;
}

export function parseNumericAmount(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const isParenNegative = cleaned.startsWith("(") && cleaned.endsWith(")");
  const numericStr = cleaned.replace(/[,$\s()CADUSD]/gi, "");
  if (!numericStr || numericStr === "-") return null;
  const val = Number(numericStr);
  if (Number.isNaN(val)) return null;
  return isParenNegative ? -Math.abs(val) : val;
}

export function createImportHash(
  date: string,
  amount: number,
  description: string,
  fitId?: string,
): string {
  if (fitId) {
    return `fitid:${fitId.trim()}`;
  }
  const normalizedDesc = description.toLowerCase().replace(/\s+/g, " ").trim();
  return `${date}|${amount.toFixed(2)}|${normalizedDesc}`;
}

const CSV_OUTFLOW_TYPES = new Set([
  "SPEND",
  "E_TRFOUT",
  "WITHDRAWAL",
  "FEE",
  "DEBIT",
  "PURCHASE",
]);
const CSV_INFLOW_TYPES = new Set([
  "DEPOSIT",
  "E_TRFIN",
  "CASHBACK",
  "INT",
  "REFUND",
]);
const CSV_EXCLUDED_TYPES = new Set(["BUY", "SELL", "DIV", "LOAN", "TRANSFER"]);

function adjustAmountByCsvType(amount: number, rawType: string): number {
  if (!rawType) return amount;
  const upperType = rawType.toUpperCase();
  if (amount > 0 && CSV_OUTFLOW_TYPES.has(upperType)) return -amount;
  if (amount < 0 && CSV_INFLOW_TYPES.has(upperType)) return Math.abs(amount);
  return amount;
}

function parseOptionalCsvColAmount(
  cols: string[],
  colIdx: number,
): number | null {
  return colIdx >= 0 ? parseNumericAmount(cols[colIdx] ?? "") : null;
}

function resolveDebitCreditAmount(
  cols: string[],
  mapping: CsvColumnMapping,
): number | null {
  const debit = parseOptionalCsvColAmount(cols, mapping.debitCol);
  const credit = parseOptionalCsvColAmount(cols, mapping.creditCol);
  if (debit !== null && debit !== 0) return -Math.abs(debit);
  if (credit !== null && credit !== 0) return Math.abs(credit);
  if (debit === 0 || credit === 0) return 0;
  return null;
}

function resolveCsvRowAmount(
  cols: string[],
  mapping: CsvColumnMapping,
  rawType: string,
): number | null {
  let amount: number | null = null;
  if (mapping.amountCol >= 0) {
    const parsed = parseNumericAmount(cols[mapping.amountCol] ?? "");
    amount = parsed !== null ? adjustAmountByCsvType(parsed, rawType) : null;
  } else {
    amount = resolveDebitCreditAmount(cols, mapping);
  }
  if (amount === null) return null;
  return mapping.invertSign ? -amount : amount;
}

function resolveCsvSuggestedCategory(
  description: string,
  amount: number,
  rawType: string,
  preparedRules: ReturnType<typeof prepareRules>,
  cashbackCategoryId: string | null,
  excludedCategoryId: string | null,
): {
  suggestedCategoryId: string | null;
  suggestedTagIds: string[] | undefined;
  matchedRuleId: string | undefined;
} {
  const matchedRule = matchTransactionAgainstPreparedRules(
    description,
    amount,
    preparedRules,
  );
  if (matchedRule) {
    return {
      suggestedCategoryId: matchedRule.categoryId,
      suggestedTagIds:
        matchedRule.tagIds && matchedRule.tagIds.length > 0
          ? matchedRule.tagIds
          : undefined,
      matchedRuleId: matchedRule.id,
    };
  }
  if (!rawType) {
    return {
      suggestedCategoryId: null,
      suggestedTagIds: undefined,
      matchedRuleId: undefined,
    };
  }
  const upperType = rawType.toUpperCase();
  if (upperType === "CASHBACK" && cashbackCategoryId) {
    return {
      suggestedCategoryId: cashbackCategoryId,
      suggestedTagIds: undefined,
      matchedRuleId: undefined,
    };
  }
  if (CSV_EXCLUDED_TYPES.has(upperType) && excludedCategoryId) {
    return {
      suggestedCategoryId: excludedCategoryId,
      suggestedTagIds: undefined,
      matchedRuleId: undefined,
    };
  }
  return {
    suggestedCategoryId: null,
    suggestedTagIds: undefined,
    matchedRuleId: undefined,
  };
}

function parseSingleCsvRow(
  cols: string[],
  mapping: CsvColumnMapping,
  accountName: string,
  existingHashes: Set<string>,
  preparedRules: ReturnType<typeof prepareRules>,
  cashbackCategoryId: string | null,
  excludedCategoryId: string | null,
  source: TransactionSource = "csv",
): ParsedImportRow | null {
  const date = normalizeDateString(cols[mapping.dateCol] ?? "");
  if (!date) return null;

  const rawDesc = (cols[mapping.descriptionCol] ?? "").trim();
  const rawType =
    mapping.typeCol >= 0 ? (cols[mapping.typeCol] ?? "").trim() : "";
  const description = rawDesc || rawType || "Bank Transaction";

  const amount = resolveCsvRowAmount(cols, mapping, rawType);
  if (amount === null) return null;

  const importHash = createImportHash(date, amount, description);
  const isDuplicate = existingHashes.has(importHash);
  const { suggestedCategoryId, suggestedTagIds, matchedRuleId } =
    resolveCsvSuggestedCategory(
      description,
      amount,
      rawType,
      preparedRules,
      cashbackCategoryId,
      excludedCategoryId,
    );

  return {
    tempId: generateId("imp"),
    date,
    description,
    originalDescription: description,
    amount,
    account: accountName,
    source,
    importHash,
    suggestedCategoryId,
    ...(suggestedTagIds ? { suggestedTagIds } : {}),
    matchedRuleId,
    isDuplicate,
    selected: !isDuplicate,
    rawMeta: rawType || undefined,
  };
}

function prepareCsvBuildContext(
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
) {
  const cbCat = categories.find(
    (c) =>
      c.id === "hb_cat_166" ||
      c.id === "cat_inc_cashback" ||
      c.name.toLowerCase().includes("cashback") ||
      c.name.toLowerCase().includes("cash back"),
  );
  const excCat = categories.find((c) => c.type === "excluded");
  return {
    existingHashes: new Set(existingTransactions.map((t) => t.importHash)),
    preparedRules: prepareRules(rules, categories),
    cashbackCategoryId: cbCat?.id ?? null,
    excludedCategoryId: excCat?.id ?? null,
  };
}

export function buildRowsFromCsv(
  parseResult: CsvParseResult,
  mapping: CsvColumnMapping,
  accountName: string,
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
): ParsedImportRow[] {
  const {
    existingHashes,
    preparedRules,
    cashbackCategoryId,
    excludedCategoryId,
  } = prepareCsvBuildContext(existingTransactions, rules, categories);
  const rows: ParsedImportRow[] = [];

  for (const cols of parseResult.rawRows) {
    const row = parseSingleCsvRow(
      cols,
      mapping,
      accountName,
      existingHashes,
      preparedRules,
      cashbackCategoryId,
      excludedCategoryId,
    );
    if (row) rows.push(row);
  }

  return rows;
}

export async function buildRowsFromCsvAsync(
  parseResult: CsvParseResult,
  mapping: CsvColumnMapping,
  accountName: string,
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
  basePercent = 45,
  source: TransactionSource = "csv",
): Promise<ParsedImportRow[]> {
  const {
    existingHashes,
    preparedRules,
    cashbackCategoryId,
    excludedCategoryId,
  } = prepareCsvBuildContext(existingTransactions, rules, categories);

  const label = source === "xlsx" ? "Excel" : "CSV";
  const total = parseResult.rawRows.length;
  const rows: ParsedImportRow[] = [];
  let sliceStart = performance.now();

  onProgress?.({
    phase: `Auto-categorizing ${label} transactions…`,
    processed: 0,
    total,
    percent: basePercent,
  });

  for (let i = 0; i < total; i += 1) {
    if ((i & 127) === 127) {
      throwIfAborted(signal);
      if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        const ratio = total > 0 ? i / total : 1;
        onProgress?.({
          phase: `Auto-categorizing ${label} transactions…`,
          processed: i,
          total,
          percent: Math.min(
            99,
            Math.round(basePercent + ratio * (100 - basePercent)),
          ),
        });
        await yieldToMain();
        throwIfAborted(signal);
        sliceStart = performance.now();
      }
    }

    const row = parseSingleCsvRow(
      parseResult.rawRows[i],
      mapping,
      accountName,
      existingHashes,
      preparedRules,
      cashbackCategoryId,
      excludedCategoryId,
      source,
    );
    if (row) rows.push(row);
  }

  onProgress?.({
    phase: `${label} ready`,
    processed: total,
    total,
    percent: 100,
  });

  return rows;
}

function extractOfxTag(block: string, tagName: string): string {
  const xmlRe = new RegExp(`<${tagName}>([^<\\r\\n]+)</${tagName}>`, "i");
  const xmlMatch = block.match(xmlRe);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRe = new RegExp(`<${tagName}>([^<\\r\\n]+)`, "i");
  const sgmlMatch = block.match(sgmlRe);
  return sgmlMatch ? sgmlMatch[1].trim() : "";
}

export interface QfxParseResult {
  suggestedAccount: string;
  rows: ParsedImportRow[];
}

function parseSingleQfxBlock(
  block: string,
  accountName: string,
  existingHashes: Set<string>,
  preparedRules: ReturnType<typeof prepareRules>,
  source: "ofx" | "qfx" = "qfx",
): ParsedImportRow | null {
  const dtPosted = extractOfxTag(block, "DTPOSTED");
  const date = normalizeDateString(dtPosted);
  if (!date) return null;

  const amtRaw = extractOfxTag(block, "TRNAMT");
  const amount = parseNumericAmount(amtRaw);
  if (amount === null) return null;

  const name = extractOfxTag(block, "NAME");
  const memo = extractOfxTag(block, "MEMO");
  const fitId = extractOfxTag(block, "FITID");
  const trnType = extractOfxTag(block, "TRNTYPE");

  let description = name;
  if (memo && memo.toLowerCase() !== name.toLowerCase()) {
    description = name ? `${name} — ${memo}` : memo;
  }
  if (!description) {
    description = trnType || `${source.toUpperCase()} Transaction`;
  }

  const importHash = createImportHash(
    date,
    amount,
    description,
    fitId || undefined,
  );
  const fallbackHash = createImportHash(date, amount, description);
  const isDuplicate =
    existingHashes.has(importHash) || existingHashes.has(fallbackHash);

  const matchedRule = matchTransactionAgainstPreparedRules(
    description,
    amount,
    preparedRules,
  );
  const suggestedTagIds =
    matchedRule?.tagIds && matchedRule.tagIds.length > 0
      ? matchedRule.tagIds
      : undefined;

  return {
    tempId: generateId(source),
    date,
    description,
    originalDescription: description,
    amount,
    account: accountName,
    source,
    importHash,
    suggestedCategoryId: matchedRule?.categoryId ?? null,
    ...(suggestedTagIds ? { suggestedTagIds } : {}),
    matchedRuleId: matchedRule?.id,
    isDuplicate,
    selected: !isDuplicate,
    rawMeta: trnType || undefined,
  };
}

function prepareQfxParserContext(
  content: string,
  accountOverride: string | undefined,
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
) {
  const org = extractOfxTag(content, "ORG");
  const acctId = extractOfxTag(content, "ACCTID");
  const maskedAcct = acctId ? `••${acctId.slice(-4)}` : "";
  const detectedAccount =
    [org, maskedAcct].filter(Boolean).join(" ") || "Bank Account";
  const accountName = accountOverride?.trim() || detectedAccount;

  const trnMatches = content.match(
    /<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi,
  );
  if (!trnMatches || trnMatches.length === 0) {
    throw new Error(
      "No <STMTTRN> transactions found inside this OFX/QFX file.",
    );
  }

  return {
    detectedAccount,
    accountName,
    trnMatches,
    existingHashes: new Set(existingTransactions.map((t) => t.importHash)),
    preparedRules: prepareRules(rules, categories),
  };
}

export function parseQfxFile(
  content: string,
  accountOverride: string | undefined,
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  source: "ofx" | "qfx" = "qfx",
): QfxParseResult {
  const {
    detectedAccount,
    accountName,
    trnMatches,
    existingHashes,
    preparedRules,
  } = prepareQfxParserContext(
    content,
    accountOverride,
    existingTransactions,
    rules,
    categories,
  );

  const rows: ParsedImportRow[] = [];
  for (const block of trnMatches) {
    const row = parseSingleQfxBlock(
      block,
      accountName,
      existingHashes,
      preparedRules,
      source,
    );
    if (row) rows.push(row);
  }

  return {
    suggestedAccount: detectedAccount,
    rows,
  };
}

export async function parseQfxFileAsync(
  content: string,
  accountOverride: string | undefined,
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
  source: "ofx" | "qfx" = "qfx",
): Promise<QfxParseResult> {
  const label = source.toUpperCase();
  onProgress?.({
    phase: "Scanning OFX / QFX blocks…",
    processed: 0,
    total: 100,
    percent: 5,
  });

  const {
    detectedAccount,
    accountName,
    trnMatches,
    existingHashes,
    preparedRules,
  } = prepareQfxParserContext(
    content,
    accountOverride,
    existingTransactions,
    rules,
    categories,
  );

  const total = trnMatches.length;
  const rows: ParsedImportRow[] = [];
  let sliceStart = performance.now();

  for (let i = 0; i < total; i += 1) {
    if ((i & 127) === 127) {
      throwIfAborted(signal);
      if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        onProgress?.({
          phase: `Parsing & matching ${label} transactions…`,
          processed: i,
          total,
          percent: Math.min(99, Math.round(10 + (i / total) * 90)),
        });
        await yieldToMain();
        throwIfAborted(signal);
        sliceStart = performance.now();
      }
    }

    const row = parseSingleQfxBlock(
      trnMatches[i],
      accountName,
      existingHashes,
      preparedRules,
      source,
    );
    if (row) rows.push(row);
  }

  onProgress?.({
    phase: `${label} ready`,
    processed: total,
    total,
    percent: 100,
  });

  return {
    suggestedAccount: detectedAccount,
    rows,
  };
}
