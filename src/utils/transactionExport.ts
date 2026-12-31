import type {
  AccountType,
  Category,
  ExportColumnConfig,
  ExportColumnKey,
  ExportDateFormat,
  TabularExportFormatSettings,
  Tag,
  Transaction,
  TransactionExportSettings,
} from "../types/finance";
import { buildCategoryDisplayNameMap, MONTH_NAMES } from "./defaults";
import { downloadBlobFile } from "./download";
import { downloadCsvRows, downloadXlsxRows } from "./tabularExport";
import { getTransactionTagIds } from "./tags";

export interface ExportColumnMeta {
  key: ExportColumnKey;
  defaultLabel: string;
  description: string;
  defaultEnabled: boolean;
}

export const EXPORT_COLUMNS_META: ExportColumnMeta[] = [
  {
    key: "date",
    defaultLabel: "Date",
    description: "Transaction posting date",
    defaultEnabled: true,
  },
  {
    key: "description",
    defaultLabel: "Description",
    description: "Edited merchant or payee description",
    defaultEnabled: true,
  },
  {
    key: "account",
    defaultLabel: "Account",
    description: "Account name",
    defaultEnabled: true,
  },
  {
    key: "category",
    defaultLabel: "Category",
    description: "Assigned category hierarchy",
    defaultEnabled: true,
  },
  {
    key: "tags",
    defaultLabel: "Tags",
    description: "Comma-separated tags",
    defaultEnabled: true,
  },
  {
    key: "type",
    defaultLabel: "Type",
    description: "Income, Expense, or Excluded",
    defaultEnabled: true,
  },
  {
    key: "amount",
    defaultLabel: "Amount",
    description: "Signed amount (inflows positive, outflows negative)",
    defaultEnabled: true,
  },
  {
    key: "currency",
    defaultLabel: "Currency",
    description: "Ledger currency code (e.g. CAD, USD)",
    defaultEnabled: true,
  },
  {
    key: "notes",
    defaultLabel: "Notes",
    description: "User notes or memos",
    defaultEnabled: true,
  },
  {
    key: "originalDescription",
    defaultLabel: "Original Description",
    description: "Raw merchant text from imported statement",
    defaultEnabled: false,
  },
  {
    key: "source",
    defaultLabel: "Source",
    description: "Import origin (csv, ofx, qfx, xlsx, xhb, manual)",
    defaultEnabled: false,
  },
  {
    key: "id",
    defaultLabel: "Transaction ID",
    description: "Internal unique identifier",
    defaultEnabled: false,
  },
];

const EXPORT_COLUMN_META_MAP = new Map<ExportColumnKey, ExportColumnMeta>(
  EXPORT_COLUMNS_META.map((m) => [m.key, m]),
);

export const EXPORT_DATE_FORMAT_OPTIONS: Array<{
  value: ExportDateFormat;
  label: string;
  example: string;
}> = [
  { value: "YYYY-MM-DD", label: "ISO (YYYY-MM-DD)", example: "2026-03-14" },
  {
    value: "YYYY/MM/DD",
    label: "Slash ISO (YYYY/MM/DD)",
    example: "2026/03/14",
  },
  { value: "MM/DD/YYYY", label: "US (MM/DD/YYYY)", example: "03/14/2026" },
  {
    value: "DD/MM/YYYY",
    label: "Day First (DD/MM/YYYY)",
    example: "14/03/2026",
  },
  {
    value: "MMM D, YYYY",
    label: "Readable (MMM D, YYYY)",
    example: "Mar 14, 2026",
  },
  { value: "YYYYMMDD", label: "Compact (YYYYMMDD)", example: "20260314" },
];

const VALID_DATE_FORMATS = new Set<ExportDateFormat>(
  EXPORT_DATE_FORMAT_OPTIONS.map((o) => o.value),
);

export const DEFAULT_XLSX_SHEET_NAME = "Transactions";

export function createDefaultColumns(): ExportColumnConfig[] {
  return EXPORT_COLUMNS_META.map((meta) => ({
    key: meta.key,
    label: meta.defaultLabel,
    enabled: meta.defaultEnabled,
  }));
}

export function createDefaultFormatSettings(
  isXlsx = false,
): TabularExportFormatSettings {
  return {
    dateFormat: "YYYY-MM-DD",
    includeHeaderRow: true,
    columns: createDefaultColumns(),
    ...(isXlsx ? { sheetName: DEFAULT_XLSX_SHEET_NAME } : {}),
  };
}

export function createDefaultExportSettings(): TransactionExportSettings {
  return {
    csv: createDefaultFormatSettings(false),
    xlsx: createDefaultFormatSettings(true),
    syncXlsxWithCsv: true,
  };
}

function parseRawExportColumn(
  item: unknown,
  seen: Set<ExportColumnKey>,
): ExportColumnConfig | null {
  if (!item || typeof item !== "object") return null;
  const obj = item as Partial<ExportColumnConfig>;
  if (typeof obj.key !== "string") return null;
  const key = obj.key as ExportColumnKey;
  const meta = EXPORT_COLUMN_META_MAP.get(key);
  if (!meta || seen.has(key)) return null;
  seen.add(key);
  const label =
    typeof obj.label === "string" && obj.label.trim()
      ? obj.label.trim().slice(0, 60)
      : meta.defaultLabel;
  return {
    key,
    label,
    enabled:
      typeof obj.enabled === "boolean" ? obj.enabled : meta.defaultEnabled,
  };
}

function normalizeColumns(raw: unknown): ExportColumnConfig[] {
  const result: ExportColumnConfig[] = [];
  const seen = new Set<ExportColumnKey>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const col = parseRawExportColumn(item, seen);
      if (col) result.push(col);
    }
  }

  for (const meta of EXPORT_COLUMNS_META) {
    if (!seen.has(meta.key)) {
      result.push({
        key: meta.key,
        label: meta.defaultLabel,
        enabled: meta.defaultEnabled,
      });
    }
  }

  // Guarantee at least one enabled column
  if (!result.some((col) => col.enabled)) {
    result[0] = { ...result[0], enabled: true };
  }

  return result;
}

function normalizeFormatSettings(
  raw: unknown,
  isXlsx: boolean,
): TabularExportFormatSettings {
  const fallback = createDefaultFormatSettings(isXlsx);
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Partial<TabularExportFormatSettings>;

  const dateFormat: ExportDateFormat =
    typeof obj.dateFormat === "string" &&
    VALID_DATE_FORMATS.has(obj.dateFormat as ExportDateFormat)
      ? (obj.dateFormat as ExportDateFormat)
      : fallback.dateFormat;

  const includeHeaderRow =
    typeof obj.includeHeaderRow === "boolean"
      ? obj.includeHeaderRow
      : fallback.includeHeaderRow;

  const columns = normalizeColumns(obj.columns);

  if (isXlsx) {
    const rawSheet =
      typeof obj.sheetName === "string" ? obj.sheetName.trim() : "";
    const safeSheet = rawSheet
      .replace(/[\\/*?:[\]]/g, "")
      .slice(0, 31)
      .trim();
    return {
      dateFormat,
      includeHeaderRow,
      columns,
      sheetName: safeSheet || DEFAULT_XLSX_SHEET_NAME,
    };
  }

  return {
    dateFormat,
    includeHeaderRow,
    columns,
  };
}

export function normalizeExportSettings(
  raw: unknown,
): TransactionExportSettings {
  if (!raw || typeof raw !== "object") {
    return createDefaultExportSettings();
  }
  const obj = raw as Partial<TransactionExportSettings>;
  const csv = normalizeFormatSettings(obj.csv, false);
  const xlsx = normalizeFormatSettings(obj.xlsx, true);
  const syncXlsxWithCsv =
    typeof obj.syncXlsxWithCsv === "boolean" ? obj.syncXlsxWithCsv : true;

  return {
    csv,
    xlsx,
    syncXlsxWithCsv,
  };
}

export function getEffectiveFormatSettings(
  settings: TransactionExportSettings | undefined,
  format: "csv" | "xlsx",
): TabularExportFormatSettings {
  const normalized = normalizeExportSettings(settings);
  if (format === "csv") return normalized.csv;
  if (normalized.syncXlsxWithCsv) {
    return {
      ...normalized.csv,
      sheetName: normalized.xlsx.sheetName || DEFAULT_XLSX_SHEET_NAME,
    };
  }
  return normalized.xlsx;
}

export function formatExportDate(
  isoDate: string,
  format: ExportDateFormat,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || "").trim());
  if (!match) return isoDate || "";
  const [, yyyy, mm, dd] = match;
  switch (format) {
    case "YYYY/MM/DD":
      return `${yyyy}/${mm}/${dd}`;
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${yyyy}`;
    case "DD/MM/YYYY":
      return `${dd}/${mm}/${yyyy}`;
    case "YYYYMMDD":
      return `${yyyy}${mm}${dd}`;
    case "MMM D, YYYY": {
      const mIdx = Math.max(0, Math.min(11, Number(mm) - 1));
      const dNum = Number(dd);
      return `${MONTH_NAMES[mIdx]} ${dNum}, ${yyyy}`;
    }
    default:
      return `${yyyy}-${mm}-${dd}`;
  }
}

export interface TransactionExportContext {
  categories: Category[];
  tags?: Tag[];
  currency: string;
  accountTypes?: Record<string, AccountType>;
  exportSettings?: TransactionExportSettings;
}

function resolveTransactionFlowLabel(
  cat: Category | undefined,
  amount: number,
): string {
  if (!cat) return amount >= 0 ? "Income" : "Expense";
  if (cat.type === "income") return "Income";
  if (cat.type === "excluded") return "Excluded";
  return "Expense";
}

function resolveTransactionExportCell(
  colKey: ExportColumnKey,
  tx: Transaction,
  meta: {
    categoryLabel: string;
    tagNames: string;
    flowLabel: string;
    dateFormat: ExportDateFormat;
    currency: string;
  },
): string | number {
  switch (colKey) {
    case "date":
      return formatExportDate(tx.date, meta.dateFormat);
    case "description":
      return tx.description;
    case "originalDescription":
      return tx.originalDescription ?? tx.description;
    case "account":
      return tx.account;
    case "category":
      return meta.categoryLabel;
    case "tags":
      return meta.tagNames;
    case "type":
      return meta.flowLabel;
    case "amount":
      return Number(tx.amount.toFixed(2));
    case "currency":
      return meta.currency;
    case "notes":
      return tx.notes ?? "";
    case "source":
      return tx.source;
    case "id":
      return tx.id;
    default:
      return "";
  }
}

export function buildTransactionExportRows(
  transactions: Transaction[],
  context: TransactionExportContext,
  format: "csv" | "xlsx",
): { rows: Array<Array<string | number>>; sheetName: string } {
  const fmtSettings = getEffectiveFormatSettings(
    context.exportSettings,
    format,
  );
  const enabledCols = fmtSettings.columns.filter((c) => c.enabled);
  const colsToUse =
    enabledCols.length > 0 ? enabledCols : [fmtSettings.columns[0]];

  const categoryMap = new Map<string, Category>(
    context.categories.map((c) => [c.id, c]),
  );
  const categoryDisplayNameMap = buildCategoryDisplayNameMap(
    context.categories,
  );
  const tagMap = new Map<string, Tag>(
    (context.tags ?? []).map((t) => [t.id, t]),
  );

  const rows: Array<Array<string | number>> = [];
  if (fmtSettings.includeHeaderRow) {
    rows.push(colsToUse.map((c) => c.label));
  }

  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    const categoryLabel = tx.categoryId
      ? (categoryDisplayNameMap.get(tx.categoryId) ?? "Uncategorized")
      : "Uncategorized";
    const tagNames = getTransactionTagIds(tx)
      .map((id) => tagMap.get(id)?.name)
      .filter((n): n is string => Boolean(n))
      .join(", ");
    const flowLabel = resolveTransactionFlowLabel(cat, tx.amount);

    const row: Array<string | number> = colsToUse.map((col) =>
      resolveTransactionExportCell(col.key, tx, {
        categoryLabel,
        tagNames,
        flowLabel,
        dateFormat: fmtSettings.dateFormat,
        currency: context.currency,
      }),
    );

    rows.push(row);
  }

  return {
    rows,
    sheetName: fmtSettings.sheetName || DEFAULT_XLSX_SHEET_NAME,
  };
}

function escapeOfxText(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .trim();
}

function toOfxDate(isoDate: string): string {
  const digits = (isoDate || "").replace(/[^0-9]/g, "");
  if (digits.length >= 8) {
    return `${digits.slice(0, 8)}120000`;
  }
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}120000`;
}

function nowOfxTimestamp(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}${hh}${mm}${ss}`;
}

function sanitizeOfxId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 255);
  return cleaned || `TX_${Date.now()}`;
}

function buildOfxPreambleLines(
  dtServer: string,
  variant: "ofx" | "qfx",
  isCreditCard: boolean,
  currency: string,
  acctId: string,
): string[] {
  const lines: string[] = [
    "OFXHEADER:100",
    "DATA:OFXSGML",
    "VERSION:102",
    "SECURITY:NONE",
    "ENCODING:USASCII",
    "CHARSET:1252",
    "COMPRESSION:NONE",
    "OLDFILEUID:NONE",
    "NEWFILEUID:NONE",
    "",
    "<OFX>",
    "<SIGNONMSGSRSV1>",
    "<SONRS>",
    "<STATUS>",
    "<CODE>0",
    "<SEVERITY>INFO",
    "</STATUS>",
    `<DTSERVER>${dtServer}`,
    "<LANGUAGE>ENG",
    "<FI>",
    "<ORG>ClearCashflow",
    "<FID>1001",
    "</FI>",
    ...(variant === "qfx" ? ["<INTU.BID>3000"] : []),
    "</SONRS>",
    "</SIGNONMSGSRSV1>",
  ];

  if (isCreditCard) {
    lines.push(
      "<CREDITCARDMSGSRSV1>",
      "<CCSTMTTRNRS>",
      "<TRNUID>1",
      "<STATUS>",
      "<CODE>0",
      "<SEVERITY>INFO",
      "</STATUS>",
      "<CCSTMTRS>",
      `<CURDEF>${escapeOfxText(currency)}`,
      "<CCACCTFROM>",
      `<ACCTID>${escapeOfxText(acctId)}`,
      "</CCACCTFROM>",
    );
  } else {
    lines.push(
      "<BANKMSGSRSV1>",
      "<STMTTRNRS>",
      "<TRNUID>1",
      "<STATUS>",
      "<CODE>0",
      "<SEVERITY>INFO",
      "</STATUS>",
      "<STMTRS>",
      `<CURDEF>${escapeOfxText(currency)}`,
      "<BANKACCTFROM>",
      "<BANKID>000000000",
      `<ACCTID>${escapeOfxText(acctId)}`,
      "<ACCTTYPE>CHECKING",
      "</BANKACCTFROM>",
    );
  }
  return lines;
}

function buildOfxTransactionMemo(
  tx: Transaction,
  singleAccount: string | null,
  categoryDisplayNameMap: Map<string, string>,
  tagMap: Map<string, Tag>,
): string {
  const memoParts: string[] = [];
  if (!singleAccount && tx.account) memoParts.push(tx.account);
  if (tx.categoryId) {
    const catName = categoryDisplayNameMap.get(tx.categoryId);
    if (catName) memoParts.push(catName);
  }
  const tagNames = getTransactionTagIds(tx)
    .map((id) => tagMap.get(id)?.name)
    .filter((n): n is string => Boolean(n));
  if (tagNames.length > 0) memoParts.push(tagNames.join(", "));
  const trimmedNotes = tx.notes?.trim();
  if (trimmedNotes) memoParts.push(trimmedNotes);
  return memoParts.join(" | ");
}

function buildOfxStatementTransactionLines(
  tx: Transaction,
  index: number,
  singleAccount: string | null,
  categoryDisplayNameMap: Map<string, string>,
  tagMap: Map<string, Tag>,
): string[] {
  const trnType = tx.amount >= 0 ? "CREDIT" : "DEBIT";
  const dtPosted = toOfxDate(tx.date);
  const fitIdSource = tx.importHash?.startsWith("fitid:")
    ? tx.importHash.slice(6)
    : tx.id || `${tx.date}-${index}`;
  const fitId = sanitizeOfxId(fitIdSource);
  const memo = buildOfxTransactionMemo(
    tx,
    singleAccount,
    categoryDisplayNameMap,
    tagMap,
  );
  const name = escapeOfxText(tx.description || "Transaction").slice(0, 32);

  const lines = [
    "<STMTTRN>",
    `<TRNTYPE>${trnType}`,
    `<DTPOSTED>${dtPosted}`,
    `<TRNAMT>${tx.amount.toFixed(2)}`,
    `<FITID>${fitId}`,
    `<NAME>${name}`,
  ];
  if (memo) {
    lines.push(`<MEMO>${escapeOfxText(memo).slice(0, 255)}`);
  }
  lines.push("</STMTTRN>");
  return lines;
}

export function serializeTransactionsToOfx(
  transactions: Transaction[],
  context: TransactionExportContext,
  variant: "ofx" | "qfx",
): string {
  const currency = (context.currency || "CAD").toUpperCase().slice(0, 3);
  const categoryDisplayNameMap = buildCategoryDisplayNameMap(
    context.categories,
  );
  const tagMap = new Map<string, Tag>(
    (context.tags ?? []).map((t) => [t.id, t]),
  );

  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const uniqueAccounts = Array.from(
    new Set(sorted.map((t) => t.account.trim()).filter(Boolean)),
  );
  const singleAccount = uniqueAccounts.length === 1 ? uniqueAccounts[0] : null;
  const acctId = singleAccount ? singleAccount.slice(0, 22) : "CLEAR_CASHFLOW";
  const accountType: AccountType | undefined = singleAccount
    ? context.accountTypes?.[singleAccount]
    : undefined;
  const isCreditCard = accountType === "credit";

  const dtServer = nowOfxTimestamp();
  const dtStart = sorted.length > 0 ? toOfxDate(sorted[0].date) : dtServer;
  const dtEnd =
    sorted.length > 0 ? toOfxDate(sorted[sorted.length - 1].date) : dtServer;

  const lines = buildOfxPreambleLines(
    dtServer,
    variant,
    isCreditCard,
    currency,
    acctId,
  );
  lines.push("<BANKTRANLIST>", `<DTSTART>${dtStart}`, `<DTEND>${dtEnd}`);

  let ledgerBalance = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const tx = sorted[i];
    ledgerBalance += tx.amount;
    lines.push(
      ...buildOfxStatementTransactionLines(
        tx,
        i,
        singleAccount,
        categoryDisplayNameMap,
        tagMap,
      ),
    );
  }

  lines.push(
    "</BANKTRANLIST>",
    "<LEDGERBAL>",
    `<BALAMT>${ledgerBalance.toFixed(2)}`,
    `<DTASOF>${dtEnd}`,
    "</LEDGERBAL>",
  );

  if (isCreditCard) {
    lines.push("</CCSTMTRS>", "</CCSTMTTRNRS>", "</CREDITCARDMSGSRSV1>");
  } else {
    lines.push("</STMTRS>", "</STMTTRNRS>", "</BANKMSGSRSV1>");
  }

  lines.push("</OFX>", "");
  return lines.join("\r\n");
}

export type TransactionExportFormat = "csv" | "xlsx" | "ofx" | "qfx";

export function exportTransactions(
  transactions: Transaction[],
  context: TransactionExportContext,
  format: TransactionExportFormat,
  filenamePrefix = "clear-cashflow-transactions",
): void {
  if (transactions.length === 0) return;
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const { rows } = buildTransactionExportRows(transactions, context, "csv");
    downloadCsvRows(rows, `${filenamePrefix}-${dateStamp}.csv`);
    return;
  }

  if (format === "xlsx") {
    const { rows, sheetName } = buildTransactionExportRows(
      transactions,
      context,
      "xlsx",
    );
    downloadXlsxRows(rows, `${filenamePrefix}-${dateStamp}.xlsx`, sheetName);
    return;
  }

  const content = serializeTransactionsToOfx(transactions, context, format);
  const mime =
    format === "qfx"
      ? "application/x-qfx;charset=utf-8"
      : "application/x-ofx;charset=utf-8";
  downloadBlobFile(content, `${filenamePrefix}-${dateStamp}.${format}`, mime);
}
