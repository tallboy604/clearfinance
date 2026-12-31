import type {
  CategorizationRule,
  Category,
  FlowType,
  ParsedImportRow,
  Transaction,
} from "../types/finance";
import {
  matchTransactionAgainstPreparedRules,
  prepareRules,
} from "./categorizer";
import { generateId } from "./defaults";
import {
  createImportHash,
  type ImportProgressCallback,
  SLICE_BUDGET_MS,
  throwIfAborted,
  yieldToMain,
} from "./importers";

interface RawHomeBankCat {
  key: string;
  name: string;
  parent?: string;
  flags?: string;
}

interface RawHomeBankAsg {
  key: string;
  flags?: string;
  pos?: string;
  name: string;
  category: string;
}

function decodeXmlEntities(value: string): string {
  if (!value.includes("&")) return value;
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAttributesFromString(attrBody: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const attrMatch of attrBody.matchAll(/(\w+)="([^"]*)"/g)) {
    attrs[attrMatch[1]] = decodeXmlEntities(attrMatch[2]);
  }
  return attrs;
}

function extractXmlTagAttributes(
  xmlText: string,
  tagName: string,
): Record<string, string>[] {
  const results: Record<string, string>[] = [];
  const tagRe = new RegExp(
    `<${tagName}\\s+((?:[^>\\"']|"[^"]*"|'[^']*')*?)\\s*/?>`,
    "g",
  );

  for (const match of xmlText.matchAll(tagRe)) {
    results.push(parseAttributesFromString(match[1]));
  }

  return results;
}

export interface HomeBankImportResult {
  categories: Category[];
  rules: CategorizationRule[];
}

export interface HomeBankParsedFile {
  categories: Category[];
  rules: CategorizationRule[];
  accounts: { key: string; name: string; type: string; count: number }[];
  rows: ParsedImportRow[];
}

export interface HomeBankParseOptions {
  /** Keep categories already assigned in the .xhb file instead of overwriting with auto-categorizer rules (default: true) */
  preserveExistingCategories?: boolean;
}

/**
 * Converts HomeBank GDate (Rata Die: days since 0001-01-01) to standard YYYY-MM-DD
 */
export function gDateToIsoDate(gdateStr: string | number): string {
  const gdate = Number(gdateStr);
  if (!gdate || Number.isNaN(gdate)) {
    return new Date().toISOString().slice(0, 10);
  }
  // 719163 is 1970-01-01 in Rata Die (day 1 is 0001-01-01)
  const ms = (gdate - 719163) * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Parses a HomeBank (.xhb) XML file and extracts its category hierarchy (<cat>)
 * and auto-assignment keyword rules (<asg>).
 */
export function parseHomeBankXhbCategoriesAndRules(
  xmlText: string,
): HomeBankImportResult {
  const rawCats: RawHomeBankCat[] = extractXmlTagAttributes(xmlText, "cat")
    .filter((c) => Boolean(c.key && c.name))
    .map((c) => ({
      key: c.key,
      name: c.name,
      parent: c.parent,
      flags: c.flags,
    }));
  const rawAsgs: RawHomeBankAsg[] = extractXmlTagAttributes(xmlText, "asg")
    .filter((a) =>
      Boolean(a.key && a.name && a.name.trim().length > 0 && a.category),
    )
    .map((a) => ({
      key: a.key,
      flags: a.flags,
      pos: a.pos,
      name: a.name,
      category: a.category,
    }));

  if (rawCats.length === 0 && rawAsgs.length === 0) {
    throw new Error(
      "No HomeBank categories (<cat>) or auto-assign rules (<asg>) were found in this file.",
    );
  }

  const rawCatMap = new Map(rawCats.map((c) => [c.key, c]));

  const inferFlowType = (cat: RawHomeBankCat): FlowType => {
    const flags = Number(cat.flags || 0);
    // HomeBank GF_INCOME = 2
    if ((flags & 2) !== 0) return "income";

    // HomeBank "Cash" group (transfers / credit card payments) excluded from cashflow totals
    if (cat.key === "156" || cat.name.trim().toLowerCase() === "cash") {
      return "excluded";
    }
    if (cat.parent) {
      const parent = rawCatMap.get(cat.parent);
      if (
        parent &&
        (parent.key === "156" || parent.name.trim().toLowerCase() === "cash")
      ) {
        return "excluded";
      }
    }

    return "expense";
  };

  const incomeParent = rawCats.find(
    (c) => !c.parent && inferFlowType(c) === "income",
  );

  const categories: Category[] = rawCats.map((cat, index) => {
    const type = inferFlowType(cat);
    let parentId: string | null = cat.parent ? `hb_cat_${cat.parent}` : null;

    // Ensure every child category shares its parent's FlowType so it always appears in reports & selectors
    if (cat.parent) {
      const parent = rawCatMap.get(cat.parent);
      if (!parent || inferFlowType(parent) !== type) {
        parentId =
          type === "income" && incomeParent && incomeParent.key !== cat.key
            ? `hb_cat_${incomeParent.key}`
            : null;
      }
    }

    return {
      id: `hb_cat_${cat.key}`,
      name: cat.name.trim(),
      type,
      parentId,
      sortOrder: index + 1,
    };
  });

  const validCategoryIds = new Set(categories.map((c) => c.id));

  const sortedAsgs = [...rawAsgs].sort(
    (a, b) => Number(a.pos || 0) - Number(b.pos || 0),
  );

  const rules: CategorizationRule[] = sortedAsgs
    .map((asg, index) => {
      const flags = Number(asg.flags || 0);
      const isRegex = (flags & 256) !== 0; // HomeBank ASGF_REGEX
      const targetCategoryId = `hb_cat_${asg.category}`;
      return {
        id: `hb_rule_${asg.key}`,
        keyword: asg.name.trim(),
        matchType: isRegex ? ("regex" as const) : ("contains" as const),
        categoryId: targetCategoryId,
        appliesTo: "all" as const,
        priority: Number(asg.pos) || index + 1,
        enabled: true,
      };
    })
    .filter((rule) => validCategoryIds.has(rule.categoryId));

  return { categories, rules };
}

function resolveHomeBankAmount(
  rawAmount: number,
  matchedCategory: Category | null | undefined,
  accType: string,
): number {
  if (matchedCategory?.type === "income") return Math.abs(rawAmount);
  if (matchedCategory?.type === "expense") return -Math.abs(rawAmount);
  return accType === "4" ? -rawAmount : rawAmount;
}

function resolveOpeCategorySuggestion(
  description: string,
  amount: number,
  sourceCategoryId: string | null,
  preserveExistingCategories: boolean,
  preparedRules: ReturnType<typeof prepareRules>,
): {
  suggestedCategoryId: string | null;
  suggestedTagIds: string[] | undefined;
  matchedRuleId: string | undefined;
} {
  if (sourceCategoryId && preserveExistingCategories) {
    return {
      suggestedCategoryId: sourceCategoryId,
      suggestedTagIds: undefined,
      matchedRuleId: undefined,
    };
  }
  const match = matchTransactionAgainstPreparedRules(
    description,
    amount,
    preparedRules,
  );
  return match
    ? {
        suggestedCategoryId: match.categoryId,
        suggestedTagIds:
          match.tagIds && match.tagIds.length > 0 ? match.tagIds : undefined,
        matchedRuleId: match.id,
      }
    : {
        suggestedCategoryId: sourceCategoryId,
        suggestedTagIds: undefined,
        matchedRuleId: undefined,
      };
}

function buildOpeDescriptionFields(
  ope: Record<string, string>,
  payeeMap: Map<string, string>,
): { description: string; originalDescription: string } {
  const wording = ope.wording?.trim();
  const payeeName = ope.payee ? payeeMap.get(ope.payee) : undefined;
  const info = ope.info?.trim();
  const description = wording || payeeName || info || "HomeBank Transaction";
  const originalDescription = wording
    ? `${wording}${payeeName ? ` (${payeeName})` : ""}`
    : description;
  return { description, originalDescription };
}

function buildRowFromOpe(
  ope: Record<string, string>,
  accountMap: Map<string, { key: string; name: string; type: string }>,
  payeeMap: Map<string, string>,
  catMap: Map<string, Category>,
  preparedRules: ReturnType<typeof prepareRules>,
  existingHashes: Set<string>,
  accountUsage: Map<string, number>,
  preserveExistingCategories: boolean,
): ParsedImportRow | null {
  const rawAmount = Number(ope.amount || 0);
  if (Number.isNaN(rawAmount)) return null;

  const acc = ope.account ? accountMap.get(ope.account) : undefined;
  if (acc) {
    accountUsage.set(acc.key, (accountUsage.get(acc.key) || 0) + 1);
  }

  const date = gDateToIsoDate(ope.date || "");
  const { description, originalDescription } = buildOpeDescriptionFields(
    ope,
    payeeMap,
  );

  const matchedCategory = ope.category
    ? catMap.get(`hb_cat_${ope.category}`)
    : null;
  const amount = resolveHomeBankAmount(
    rawAmount,
    matchedCategory,
    acc?.type || "1",
  );
  const sourceCategoryId = matchedCategory ? matchedCategory.id : null;
  const { suggestedCategoryId, suggestedTagIds, matchedRuleId } =
    resolveOpeCategorySuggestion(
      description,
      amount,
      sourceCategoryId,
      preserveExistingCategories,
      preparedRules,
    );

  const importHash = createImportHash(date, amount, description);
  const isDuplicate = existingHashes.has(importHash);

  return {
    tempId: generateId("imp"),
    date,
    description,
    originalDescription,
    amount,
    account: acc ? acc.name : "HomeBank Account",
    suggestedCategoryId,
    ...(suggestedTagIds ? { suggestedTagIds } : {}),
    sourceCategoryId,
    matchedRuleId,
    isDuplicate,
    selected: !isDuplicate,
    source: "xhb",
    importHash,
  };
}

function prepareXhbMetadata(
  xmlText: string,
  appRules: CategorizationRule[],
  appCategories: Category[],
) {
  let categories: Category[] = [];
  let rules: CategorizationRule[] = [];

  try {
    const res = parseHomeBankXhbCategoriesAndRules(xmlText);
    categories = res.categories;
    rules = res.rules;
  } catch {
    categories = [...appCategories];
    rules = [...appRules];
  }

  const catMap = new Map<string, Category>();
  for (const c of appCategories) catMap.set(c.id, c);
  for (const c of categories) catMap.set(c.id, c);
  const allCategories = Array.from(catMap.values());
  const effectiveRules = rules.length > 0 ? rules : appRules;
  const preparedRules = prepareRules(effectiveRules, allCategories);

  const rawAccounts = extractXmlTagAttributes(xmlText, "account");
  const accountMap = new Map<
    string,
    { key: string; name: string; type: string }
  >();
  for (const a of rawAccounts) {
    if (a.key) {
      accountMap.set(a.key, {
        key: a.key,
        name: a.name?.trim() || `Account ${a.key}`,
        type: a.type || "1",
      });
    }
  }

  const rawPayees = extractXmlTagAttributes(xmlText, "pay");
  const payeeMap = new Map<string, string>();
  for (const p of rawPayees) {
    if (p.key && p.name) {
      payeeMap.set(p.key, p.name.trim());
    }
  }

  return {
    categories,
    rules,
    catMap,
    preparedRules,
    accountMap,
    payeeMap,
  };
}

function createOpeTagRegex(): RegExp {
  return /<ope\s+((?:[^>"']|"[^"]*"|'[^']*')*?)\s*\/?>/g;
}

function finalizeXhbParsedFile(
  categories: Category[],
  rules: CategorizationRule[],
  accountMap: Map<string, { key: string; name: string; type: string }>,
  accountUsage: Map<string, number>,
  rows: ParsedImportRow[],
): HomeBankParsedFile {
  rows.sort((a, b) => b.date.localeCompare(a.date));

  const accounts = Array.from(accountMap.values()).map((a) => ({
    key: a.key,
    name: a.name,
    type: a.type,
    count: accountUsage.get(a.key) || 0,
  }));

  return {
    categories,
    rules,
    accounts,
    rows,
  };
}

/**
 * Synchronous HomeBank parser (uses precompiled rules)
 */
export function parseHomeBankXhbFile(
  xmlText: string,
  existingTransactions: Transaction[] = [],
  appRules: CategorizationRule[] = [],
  appCategories: Category[] = [],
  options: HomeBankParseOptions = {},
): HomeBankParsedFile {
  const preserveExistingCategories = options.preserveExistingCategories ?? true;
  const { categories, rules, catMap, preparedRules, accountMap, payeeMap } =
    prepareXhbMetadata(xmlText, appRules, appCategories);

  const existingHashes = new Set(existingTransactions.map((t) => t.importHash));
  const accountUsage = new Map<string, number>();
  const rows: ParsedImportRow[] = [];

  for (const match of xmlText.matchAll(createOpeTagRegex())) {
    const ope = parseAttributesFromString(match[1]);
    const row = buildRowFromOpe(
      ope,
      accountMap,
      payeeMap,
      catMap,
      preparedRules,
      existingHashes,
      accountUsage,
      preserveExistingCategories,
    );
    if (row) rows.push(row);
  }

  if (rows.length === 0 && categories.length === 0) {
    throw new Error(
      "The selected file does not appear to be a valid HomeBank (.xhb) file.",
    );
  }

  return finalizeXhbParsedFile(
    categories,
    rules,
    accountMap,
    accountUsage,
    rows,
  );
}

/**
 * Non-blocking chunked HomeBank (.xhb) parser with progress reporting & cancellation
 */
export async function parseHomeBankXhbFileAsync(
  xmlText: string,
  existingTransactions: Transaction[] = [],
  appRules: CategorizationRule[] = [],
  appCategories: Category[] = [],
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
  options: HomeBankParseOptions = {},
): Promise<HomeBankParsedFile> {
  const preserveExistingCategories = options.preserveExistingCategories ?? true;
  onProgress?.({
    phase: "Reading accounts, categories & rules…",
    processed: 0,
    total: 100,
    percent: 4,
  });

  await yieldToMain();
  throwIfAborted(signal);

  const { categories, rules, catMap, preparedRules, accountMap, payeeMap } =
    prepareXhbMetadata(xmlText, appRules, appCategories);

  const existingHashes = new Set(existingTransactions.map((t) => t.importHash));
  const accountUsage = new Map<string, number>();
  const rows: ParsedImportRow[] = [];

  const xmlLen = Math.max(1, xmlText.length);
  let sliceStart = performance.now();
  let count = 0;

  onProgress?.({
    phase: "Parsing HomeBank transactions…",
    processed: 0,
    total: 0,
    percent: 10,
  });

  for (const match of xmlText.matchAll(createOpeTagRegex())) {
    const ope = parseAttributesFromString(match[1]);
    const row = buildRowFromOpe(
      ope,
      accountMap,
      payeeMap,
      catMap,
      preparedRules,
      existingHashes,
      accountUsage,
      preserveExistingCategories,
    );
    if (row) rows.push(row);
    count += 1;

    if ((count & 127) === 127) {
      throwIfAborted(signal);
      if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        const byteRatio = (match.index ?? 0) / xmlLen;
        const pct = Math.min(92, Math.max(12, Math.round(10 + byteRatio * 82)));
        onProgress?.({
          phase: `Parsing HomeBank transactions (${count.toLocaleString()} read)…`,
          processed: count,
          total: 0,
          percent: pct,
        });
        await yieldToMain();
        throwIfAborted(signal);
        sliceStart = performance.now();
      }
    }
  }

  if (rows.length === 0 && categories.length === 0) {
    throw new Error(
      "The selected file does not appear to be a valid HomeBank (.xhb) file.",
    );
  }

  onProgress?.({
    phase: `Sorting ${rows.length.toLocaleString()} transactions…`,
    processed: rows.length,
    total: rows.length,
    percent: 95,
  });
  await yieldToMain();
  throwIfAborted(signal);

  const result = finalizeXhbParsedFile(
    categories,
    rules,
    accountMap,
    accountUsage,
    rows,
  );

  onProgress?.({
    phase: "Ready to review",
    processed: rows.length,
    total: rows.length,
    percent: 100,
  });

  return result;
}

function recategorizeXhbRow(
  row: ParsedImportRow,
  validCatIds: Set<string>,
  preserveExistingCategories: boolean,
  preparedRules: ReturnType<typeof prepareRules>,
): ParsedImportRow {
  const sourceCatId =
    row.sourceCategoryId && validCatIds.has(row.sourceCategoryId)
      ? row.sourceCategoryId
      : null;
  const { suggestedCategoryId, suggestedTagIds, matchedRuleId } =
    resolveOpeCategorySuggestion(
      row.description,
      row.amount,
      sourceCatId,
      preserveExistingCategories,
      preparedRules,
    );
  return {
    ...row,
    suggestedCategoryId,
    suggestedTagIds,
    matchedRuleId,
  };
}

/**
 * Re-applies auto-categorization rules across parsed .xhb rows without re-parsing XML.
 * When preserveExistingCategories is true (default), rows that already have a category set
 * in the .xhb file keep their original category and are not overwritten by keyword rules.
 */
export async function reapplyXhbCategorizationAsync(
  rows: ParsedImportRow[],
  rules: CategorizationRule[],
  categories: Category[],
  preserveExistingCategories: boolean,
  onProgress?: ImportProgressCallback,
  signal?: AbortSignal,
): Promise<ParsedImportRow[]> {
  const total = rows.length;
  const preparedRules = prepareRules(rules, categories);
  const validCatIds = new Set(categories.map((c) => c.id));
  const updated: ParsedImportRow[] = new Array(total);
  const phaseLabel = preserveExistingCategories
    ? "Restoring .xhb categories…"
    : "Running auto-categorizer…";
  let sliceStart = performance.now();

  onProgress?.({ phase: phaseLabel, processed: 0, total, percent: 5 });

  for (let i = 0; i < total; i += 1) {
    updated[i] = recategorizeXhbRow(
      rows[i],
      validCatIds,
      preserveExistingCategories,
      preparedRules,
    );

    if ((i & 127) === 127) {
      throwIfAborted(signal, "Operation cancelled");
      if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        onProgress?.({
          phase: phaseLabel,
          processed: i + 1,
          total,
          percent: Math.min(
            98,
            Math.round(((i + 1) / Math.max(1, total)) * 98),
          ),
        });
        await yieldToMain();
        throwIfAborted(signal, "Operation cancelled");
        sliceStart = performance.now();
      }
    }
  }

  onProgress?.({ phase: "Done", processed: total, total, percent: 100 });
  return updated;
}
