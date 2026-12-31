import { AlertCircle, FileUp, X } from "lucide-react";
import type React from "react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CategorizationRule,
  Category,
  ParsedImportRow,
  Transaction,
} from "../types/finance";
import {
  type HomeBankParsedFile,
  parseHomeBankXhbFileAsync,
  reapplyXhbCategorizationAsync,
} from "../utils/homebank";
import {
  buildRowsFromCsvAsync,
  type CsvColumnMapping,
  type CsvParseResult,
  createImportHash,
  detectCsvStructureAsync,
  detectXlsxStructureAsync,
  type ImportProgress,
  parseQfxFileAsync,
} from "../utils/importers";
import {
  AccountImportControls,
  ImportDropZone,
  ImportModalFooter,
  ImportPreviewList,
  ImportSummaryStrip,
  XhbImportControls,
} from "./ImportModalSections";
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";
import { ProgressBar } from "./TaskProgressOverlay";

interface ImportModalProps {
  open: boolean;
  currency: string;
  categories: Category[];
  rules: CategorizationRule[];
  existingTransactions: Transaction[];
  onClose: () => void;
  onImport: (
    rows: ParsedImportRow[],
    xhbConfig?: { categories: Category[]; rules: CategorizationRule[] },
    onProgress?: (progress: ImportProgress) => void,
  ) => Promise<void> | void;
}

type ImportFileKind = "csv" | "xlsx" | "ofx" | "qfx" | "xhb";

interface LoadedImportFile {
  file: File;
  text?: string;
  buffer?: ArrayBuffer;
  kind: ImportFileKind;
}

interface ImportStats {
  total: number;
  selectedCount: number;
  duplicates: number;
  autoMatched: number;
  ruleMatched: number;
  fromSource: number;
}

function isExcelFile(file: File): boolean {
  const nameLower = file.name.toLowerCase();
  return nameLower.endsWith(".xlsx") || nameLower.endsWith(".xls");
}

function classifyFileType(file: File, text?: string): ImportFileKind {
  const nameLower = file.name.toLowerCase();
  if (nameLower.endsWith(".xlsx") || nameLower.endsWith(".xls")) return "xlsx";
  if (nameLower.endsWith(".xhb") || text?.includes("<homebank")) return "xhb";
  if (nameLower.endsWith(".ofx")) return "ofx";
  if (nameLower.endsWith(".qfx") || text?.includes("<OFX>")) return "qfx";
  if (nameLower.endsWith(".csv") || nameLower.endsWith(".txt")) return "csv";
  throw new Error(
    `Unsupported file "${file.name}". Please upload .csv, .xlsx, .ofx, .qfx, or .xhb files.`,
  );
}

function areCsvHeadersCompatible(
  a: CsvParseResult,
  b: CsvParseResult,
): boolean {
  if (a.format !== b.format || a.headers.length !== b.headers.length) {
    return false;
  }
  return a.headers.every(
    (header, idx) =>
      header.trim().toLowerCase() === b.headers[idx].trim().toLowerCase(),
  );
}

async function loadImportFiles(
  files: File[],
  signal: AbortSignal,
): Promise<LoadedImportFile[] | null> {
  const loaded: LoadedImportFile[] = [];
  for (const file of files) {
    if (signal.aborted) return null;
    if (isExcelFile(file)) {
      const buffer = await file.arrayBuffer();
      if (signal.aborted) return null;
      loaded.push({ file, buffer, kind: "xlsx" });
    } else {
      const text = await file.text();
      if (signal.aborted) return null;
      loaded.push({ file, text, kind: classifyFileType(file, text) });
    }
  }
  return loaded;
}

function assertCompatibleLoadedFiles(
  loaded: LoadedImportFile[],
): ImportFileKind {
  const primaryKind = loaded[0].kind;
  const isBankGroup = (k: ImportFileKind) => k === "ofx" || k === "qfx";
  const compatible = loaded.every((item) =>
    isBankGroup(primaryKind)
      ? isBankGroup(item.kind)
      : item.kind === primaryKind,
  );
  if (!compatible) {
    throw new Error(
      "All selected files must be the same format (all CSV, all Excel, or all OFX/QFX) to import together.",
    );
  }
  if (primaryKind === "xhb" && loaded.length > 1) {
    throw new Error(
      "Multiple files are only supported for CSV, Excel (.xlsx), or OFX/QFX statements. Please select one HomeBank (.xhb) file at a time.",
    );
  }
  return primaryKind;
}

function scaleFileProgress(
  p: ImportProgress,
  fileName: string,
  idx: number,
  total: number,
  capPercent: number,
): ImportProgress {
  return {
    ...p,
    phase: total > 1 ? `Reading ${fileName} (${idx + 1}/${total})…` : p.phase,
    percent: Math.min(
      capPercent,
      Math.round(((idx + p.percent / capPercent) / total) * capPercent),
    ),
  };
}

function mergeBatchRows(
  target: ParsedImportRow[],
  rows: ParsedImportRow[],
  seenBatchHashes: Set<string>,
): void {
  for (const row of rows) {
    const isBatchDup = seenBatchHashes.has(row.importHash);
    if (!isBatchDup) seenBatchHashes.add(row.importHash);
    target.push(
      isBatchDup && !row.isDuplicate
        ? { ...row, isDuplicate: true, selected: false }
        : row,
    );
  }
}

async function parseBankStatementsBatch(
  loaded: LoadedImportFile[],
  existingTransactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  onProgress: (p: ImportProgress) => void,
  signal: AbortSignal,
): Promise<{ rows: ParsedImportRow[]; suggestedAccount: string } | null> {
  const allRows: ParsedImportRow[] = [];
  const seenBatchHashes = new Set<string>();
  let firstSuggestedAccount = "";

  for (let idx = 0; idx < loaded.length; idx += 1) {
    if (signal.aborted) return null;
    const { file, text = "", kind } = loaded[idx];
    const parsedBank = await parseQfxFileAsync(
      text,
      undefined,
      existingTransactions,
      rules,
      categories,
      (p) =>
        onProgress({
          ...p,
          phase:
            loaded.length > 1
              ? `Parsing ${file.name} (${idx + 1}/${loaded.length})…`
              : p.phase,
          percent: Math.min(
            99,
            Math.round(((idx + p.percent / 100) / loaded.length) * 100),
          ),
        }),
      signal,
      kind === "ofx" ? "ofx" : "qfx",
    );
    if (signal.aborted) return null;
    if (!firstSuggestedAccount) {
      firstSuggestedAccount = parsedBank.suggestedAccount;
    }
    for (const row of parsedBank.rows) {
      const fallbackHash = createImportHash(
        row.date,
        row.amount,
        row.description,
      );
      const isBatchDup =
        seenBatchHashes.has(row.importHash) ||
        seenBatchHashes.has(fallbackHash);
      seenBatchHashes.add(row.importHash);
      seenBatchHashes.add(fallbackHash);
      allRows.push({
        ...row,
        account: "",
        isDuplicate: row.isDuplicate || isBatchDup,
        selected: row.selected && !isBatchDup,
      });
    }
  }
  return { rows: allRows, suggestedAccount: firstSuggestedAccount };
}

async function parseTabularBatch(
  loaded: LoadedImportFile[],
  kind: "csv" | "xlsx",
  onProgress: (p: ImportProgress) => void,
  signal: AbortSignal,
): Promise<CsvParseResult[] | null> {
  const parsedList: CsvParseResult[] = [];
  const mismatchLabel = kind === "xlsx" ? "columns of" : "CSV columns of";
  const formatHint =
    kind === "xlsx"
      ? "Excel files with the same format."
      : "CSV files with the same format.";

  for (let idx = 0; idx < loaded.length; idx += 1) {
    if (signal.aborted) return null;
    const item = loaded[idx];
    const progressCb = (p: ImportProgress) =>
      onProgress(scaleFileProgress(p, item.file.name, idx, loaded.length, 45));
    let parsed: CsvParseResult | null = null;
    if (kind === "xlsx") {
      if (!item.buffer) continue;
      parsed = await detectXlsxStructureAsync(item.buffer, progressCb, signal);
    } else {
      parsed = await detectCsvStructureAsync(
        item.text ?? "",
        progressCb,
        signal,
      );
    }
    if (signal.aborted) return null;
    if (
      parsedList.length > 0 &&
      !areCsvHeadersCompatible(parsedList[0], parsed)
    ) {
      throw new Error(
        `File "${item.file.name}" does not match the ${mismatchLabel} "${loaded[0].file.name}". Please select ${formatHint}`,
      );
    }
    parsedList.push(parsed);
  }
  return parsedList;
}

function getSuggestedTabularAccount(
  fileName: string,
  primary: CsvParseResult,
  kind: "csv" | "xlsx",
): string {
  if (kind === "csv" && primary.format === "wealthsimple") {
    return "Wealthsimple Cash";
  }
  return fileName.replace(/\.[^.]+$/, "").slice(0, 32) || "Bank Account";
}

function computeImportStats(previewRows: ParsedImportRow[]): ImportStats {
  let selectedCount = 0;
  let duplicates = 0;
  let autoMatched = 0;
  let ruleMatched = 0;
  let fromSource = 0;
  for (const r of previewRows) {
    if (r.isDuplicate) duplicates += 1;
    if (!r.selected) continue;
    selectedCount += 1;
    if (r.suggestedCategoryId === null) continue;
    autoMatched += 1;
    if (r.matchedRuleId) ruleMatched += 1;
    else if (r.sourceCategoryId) fromSource += 1;
  }
  return {
    total: previewRows.length,
    selectedCount,
    duplicates,
    autoMatched,
    ruleMatched,
    fromSource,
  };
}

function getImportSummaryHeadline(
  fileType: ImportFileKind | null,
  fileNames: string[],
  xhbParsed: HomeBankParsedFile | null,
  csvResults: CsvParseResult[],
): string {
  const isMulti = fileNames.length > 1;
  if (fileType === "xhb") {
    return `HomeBank file parsed (${xhbParsed?.accounts.length || 0} accounts)`;
  }
  if (fileType === "xlsx") {
    return isMulti
      ? `${fileNames.length} Excel files parsed`
      : "Excel (.xlsx) parsed";
  }
  if (fileType === "csv" && csvResults[0]?.format === "wealthsimple") {
    return isMulti
      ? `${fileNames.length} WealthSimple CSV files detected`
      : "WealthSimple CSV detected";
  }
  if (fileType === "ofx" || fileType === "qfx") {
    return isMulti
      ? `${fileNames.length} OFX / QFX statements parsed`
      : `${fileType.toUpperCase()} statement parsed`;
  }
  return isMulti ? `${fileNames.length} CSV files parsed` : "CSV parsed";
}

function getDropZoneLabel(fileNames: string[]): string {
  if (fileNames.length === 0) {
    return "Choose CSV, Excel (.xlsx), OFX / QFX, or HomeBank (.xhb) file(s)";
  }
  if (fileNames.length === 1) return fileNames[0];
  return `${fileNames.length} files selected (${fileNames.join(", ")})`;
}

function resolveXhbSources(
  xhbParsed: HomeBankParsedFile,
  nextImportConfig: boolean,
  fallbackRules: CategorizationRule[],
  fallbackCategories: Category[],
) {
  const activeRules =
    nextImportConfig && xhbParsed.rules.length > 0
      ? xhbParsed.rules
      : fallbackRules;
  const activeCategories =
    nextImportConfig && xhbParsed.categories.length > 0
      ? xhbParsed.categories
      : fallbackCategories;
  return { activeRules, activeCategories };
}

function getNonAbortErrorMessage(
  err: unknown,
  fallback: string,
): string | null {
  if (err instanceof DOMException && err.name === "AbortError") {
    return null;
  }
  return err instanceof Error ? err.message : fallback;
}

export function ImportModal({
  open,
  currency,
  categories,
  rules,
  existingTransactions,
  onClose,
  onImport,
}: ImportModalProps) {
  const xhbAccountFilterId = useId();
  const dateColId = useId();
  const descColId = useId();
  const amountColId = useId();
  const typeColId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [fileNames, setFileNames] = useState<string[]>([]);
  const [fileType, setFileType] = useState<
    "csv" | "xlsx" | "ofx" | "qfx" | "xhb" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Async progress state (parsing OR committing into ledger)
  const [isParsing, setIsParsing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);

  // CSV state
  const [csvResults, setCsvResults] = useState<CsvParseResult[]>([]);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping | null>(null);

  // XHB state
  const [xhbParsed, setXhbParsed] = useState<HomeBankParsedFile | null>(null);
  const [importXhbCategoriesAndRules, setImportXhbCategoriesAndRules] =
    useState(true);
  const [preserveExistingXhbCategories, setPreserveExistingXhbCategories] =
    useState(true);
  const [selectedXhbAccount, setSelectedXhbAccount] = useState<string>("all");
  const [displayLimit, setDisplayLimit] = useState(100);

  // Parsed rows preview
  const [selectedAccountOption, setSelectedAccountOption] =
    useState<string>("");
  const [newAccountName, setNewAccountName] = useState<string>("");
  const [suggestedAccountHint, setSuggestedAccountHint] = useState<string>("");
  const [previewRows, setPreviewRows] = useState<ParsedImportRow[]>([]);
  const [showColumnMapper, setShowColumnMapper] = useState(false);

  const existingAccounts = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < existingTransactions.length; i += 1) {
      const acct = existingTransactions[i].account?.trim();
      if (acct) set.add(acct);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingTransactions]);

  const isCreatingNewAccount = selectedAccountOption === "__new__";
  const resolvedAccount = isCreatingNewAccount
    ? newAccountName.trim()
    : selectedAccountOption.trim();

  const abortOngoingParse = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => abortOngoingParse, [abortOngoingParse]);

  const resetState = () => {
    abortOngoingParse();
    setFileNames([]);
    setFileType(null);
    setError(null);
    setIsParsing(false);
    setIsCommitting(false);
    setProgress(null);
    setCsvResults([]);
    setCsvMapping(null);
    setXhbParsed(null);
    setImportXhbCategoriesAndRules(true);
    setPreserveExistingXhbCategories(true);
    setSelectedXhbAccount("all");
    setDisplayLimit(100);
    setSelectedAccountOption("");
    setNewAccountName("");
    setSuggestedAccountHint("");
    setPreviewRows([]);
    setShowColumnMapper(false);
  };

  const handleClose = () => {
    if (isCommitting) return;
    resetState();
    onClose();
  };

  const rebuildCsvPreview = async (
    parsedList: CsvParseResult[],
    mapping: CsvColumnMapping,
    acct: string,
    signal?: AbortSignal,
    basePercent = 45,
    source: "csv" | "xlsx" = "csv",
  ) => {
    const allRows: ParsedImportRow[] = [];
    const seenBatchHashes = new Set<string>();
    const totalFiles = Math.max(1, parsedList.length);

    for (let fileIdx = 0; fileIdx < parsedList.length; fileIdx += 1) {
      if (signal?.aborted)
        throw new DOMException("Import cancelled", "AbortError");
      const sliceSpan = (100 - basePercent) / totalFiles;
      const sliceStart = Math.round(basePercent + fileIdx * sliceSpan);

      const rows = await buildRowsFromCsvAsync(
        parsedList[fileIdx],
        mapping,
        acct.trim(),
        existingTransactions,
        rules,
        categories,
        (p) => {
          const scaled = Math.min(
            99,
            Math.round(
              sliceStart +
                ((p.percent - basePercent) / Math.max(1, 100 - basePercent)) *
                  sliceSpan,
            ),
          );
          setProgress({
            ...p,
            phase:
              totalFiles > 1
                ? `Auto-categorizing file ${fileIdx + 1} of ${totalFiles}…`
                : p.phase,
            percent: Math.max(sliceStart, scaled),
          });
        },
        signal,
        basePercent,
        source,
      );

      mergeBatchRows(allRows, rows, seenBatchHashes);
    }

    setPreviewRows(allRows);
  };

  const processLoadedImport = async (
    loaded: LoadedImportFile[],
    primaryKind: ImportFileKind,
    signal: AbortSignal,
  ) => {
    if (primaryKind === "xhb") {
      setFileType("xhb");
      setImportXhbCategoriesAndRules(true);
      setPreserveExistingXhbCategories(true);
      const parsed = await parseHomeBankXhbFileAsync(
        loaded[0].text ?? "",
        existingTransactions,
        rules,
        categories,
        (p) => setProgress(p),
        signal,
        { preserveExistingCategories: true },
      );
      if (signal.aborted) return;
      setXhbParsed(parsed);
      setSelectedXhbAccount("all");
      setDisplayLimit(100);
      setPreviewRows(parsed.rows);
      return;
    }

    if (primaryKind === "ofx" || primaryKind === "qfx") {
      setFileType(primaryKind);
      const result = await parseBankStatementsBatch(
        loaded,
        existingTransactions,
        rules,
        categories,
        (p) => setProgress(p),
        signal,
      );
      if (!result || signal.aborted) return;
      setSuggestedAccountHint(result.suggestedAccount);
      setPreviewRows(result.rows);
      return;
    }

    setFileType(primaryKind);
    const parsedList = await parseTabularBatch(
      loaded,
      primaryKind,
      (p) => setProgress(p),
      signal,
    );
    if (!parsedList || signal.aborted) return;
    const primary = parsedList[0];
    setCsvResults(parsedList);
    setCsvMapping(primary.detectedMapping);
    setSuggestedAccountHint(
      getSuggestedTabularAccount(loaded[0].file.name, primary, primaryKind),
    );
    await rebuildCsvPreview(
      parsedList,
      primary.detectedMapping,
      "",
      signal,
      45,
      primaryKind,
    );
  };

  const processFiles = async (files: File[]) => {
    if (files.length === 0) return;

    abortOngoingParse();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError(null);
    setIsParsing(true);
    setPreviewRows([]);
    setCsvResults([]);
    setCsvMapping(null);
    setXhbParsed(null);
    setSelectedAccountOption("");
    setNewAccountName("");
    setSuggestedAccountHint("");
    setFileNames(files.map((f) => f.name));
    setProgress({
      phase:
        files.length > 1
          ? `Reading ${files.length} files…`
          : `Reading ${files[0].name}…`,
      processed: 0,
      total: 100,
      percent: 2,
    });

    try {
      const loaded = await loadImportFiles(files, controller.signal);
      if (!loaded || controller.signal.aborted) return;
      const primaryKind = assertCompatibleLoadedFiles(loaded);
      await processLoadedImport(loaded, primaryKind, controller.signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(
        err instanceof Error
          ? err.message
          : "Unable to parse the selected file(s).",
      );
      setFileType(null);
      setCsvResults([]);
      setCsvMapping(null);
      setXhbParsed(null);
      setPreviewRows([]);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsParsing(false);
        setProgress(null);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) processFiles(files);
    e.target.value = "";
  };

  const applyAccountToPreviewRows = (acct: string) => {
    const trimmed = acct.trim();
    setPreviewRows((prev) => prev.map((r) => ({ ...r, account: trimmed })));
  };

  const handleAccountSelectChange = (option: string) => {
    setSelectedAccountOption(option);
    if (option === "__new__") {
      applyAccountToPreviewRows(newAccountName);
    } else {
      applyAccountToPreviewRows(option);
    }
  };

  const handleNewAccountNameChange = (value: string) => {
    setNewAccountName(value);
    applyAccountToPreviewRows(value);
  };

  const handleMappingChange = async (patch: Partial<CsvColumnMapping>) => {
    if (csvResults.length === 0 || !csvMapping) return;
    abortOngoingParse();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const next = { ...csvMapping, ...patch };
    setCsvMapping(next);
    setIsParsing(true);
    try {
      const source = fileType === "xlsx" ? "xlsx" : "csv";
      await rebuildCsvPreview(
        csvResults,
        next,
        resolvedAccount,
        controller.signal,
        0,
        source,
      );
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setError(
          err instanceof Error ? err.message : "Unable to re-map columns.",
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsParsing(false);
        setProgress(null);
      }
    }
  };

  const toggleFlipSigns = () => {
    if (
      (fileType === "csv" || fileType === "xlsx") &&
      csvResults.length > 0 &&
      csvMapping
    ) {
      handleMappingChange({ invertSign: !csvMapping.invertSign });
    } else {
      setPreviewRows((prev) => prev.map((r) => ({ ...r, amount: -r.amount })));
    }
  };

  const handleXhbAccountFilter = (accKey: string) => {
    setSelectedXhbAccount(accKey);
    setDisplayLimit(100);
  };

  // Filter preview rows by selected account for XHB files
  const filteredRows = useMemo(() => {
    if (fileType !== "xhb" || selectedXhbAccount === "all" || !xhbParsed) {
      return previewRows;
    }
    const acc = xhbParsed.accounts.find((a) => a.key === selectedXhbAccount);
    if (!acc) return previewRows;
    return previewRows.filter((r) => r.account === acc.name);
  }, [fileType, selectedXhbAccount, xhbParsed, previewRows]);

  const displayedSlice = useMemo(() => {
    return filteredRows.slice(0, displayLimit);
  }, [filteredRows, displayLimit]);

  const effectivePreviewCategories = useMemo(() => {
    if (
      fileType === "xhb" &&
      importXhbCategoriesAndRules &&
      xhbParsed?.categories.length
    ) {
      return xhbParsed.categories;
    }
    return categories;
  }, [fileType, importXhbCategoriesAndRules, xhbParsed, categories]);

  const reapplyXhbOptions = async (
    nextPreserve: boolean,
    nextImportConfig: boolean,
  ) => {
    if (!xhbParsed) return;
    if (previewRows.length === 0) return;
    abortOngoingParse();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsParsing(true);
    setError(null);
    const { activeRules, activeCategories } = resolveXhbSources(
      xhbParsed,
      nextImportConfig,
      rules,
      categories,
    );
    try {
      const updated = await reapplyXhbCategorizationAsync(
        previewRows,
        activeRules,
        activeCategories,
        nextPreserve,
        setProgress,
        controller.signal,
      );
      if (!controller.signal.aborted) setPreviewRows(updated);
    } catch (err) {
      const msg = getNonAbortErrorMessage(err, "Unable to update categories.");
      if (msg) setError(msg);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsParsing(false);
        setProgress(null);
      }
    }
  };

  const stats = useMemo(() => computeImportStats(previewRows), [previewRows]);

  const requiresAccountSelection = previewRows.length > 0 && fileType !== "xhb";
  const missingRequiredAccount = requiresAccountSelection && !resolvedAccount;

  const handleConfirmImport = async () => {
    if (
      stats.selectedCount === 0 ||
      missingRequiredAccount ||
      isCommitting ||
      isParsing
    )
      return;
    setIsCommitting(true);
    setProgress({
      phase: `Preparing ${stats.selectedCount.toLocaleString()} transactions…`,
      processed: 0,
      total: stats.selectedCount,
      percent: 0,
    });

    try {
      const selected = previewRows.filter((r) => r.selected);
      if (fileType === "xhb" && importXhbCategoriesAndRules && xhbParsed) {
        await onImport(
          selected,
          {
            categories: xhbParsed.categories,
            rules: xhbParsed.rules,
          },
          (p) => setProgress(p),
        );
      } else {
        const stamped = selected.map((r) => ({
          ...r,
          account: resolvedAccount,
        }));
        await onImport(stamped, undefined, (p) => setProgress(p));
      }
      resetState();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to complete import.",
      );
      setIsCommitting(false);
      setProgress(null);
    }
  };

  if (!open) return null;

  const isBusy = isParsing || isCommitting;
  const isCompactDropZone = previewRows.length > 0 || isBusy;
  const summaryHeadline = getImportSummaryHeadline(
    fileType,
    fileNames,
    xhbParsed,
    csvResults,
  );
  const progressProcessed =
    progress && progress.total > 0 && progress.total !== 100
      ? progress.processed
      : undefined;
  const progressTotal =
    progress && progress.total > 0 && progress.total !== 100
      ? progress.total
      : undefined;

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCommitting) handleClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isCommitting) handleClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-4xl`}>
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_BLUE}>
              <FileUp className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="import-modal-title" className={MODAL_TITLE}>
                Import Data
              </h2>
              <p className={MODAL_SUBTITLE}>
                Supports CSV, Excel (.xlsx), bank OFX / QFX, and HomeBank (.xhb)
                files (multiple CSV, Excel, or OFX/QFX files allowed for one
                account)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCommitting}
            onClick={handleClose}
            aria-label="Close import dialog"
            className={`${MODAL_CLOSE_BTN} disabled:opacity-40`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`${MODAL_BODY} space-y-3`}>
          <ImportDropZone
            fileInputRef={fileInputRef}
            fileNames={fileNames}
            isBusy={isBusy}
            isCommitting={isCommitting}
            isDragging={isDragging}
            isCompact={isCompactDropZone}
            label={getDropZoneLabel(fileNames)}
            onDragChange={setIsDragging}
            onFilesDropped={processFiles}
            onFileInputChange={handleFileChange}
          />

          {isBusy && progress && (
            <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-xl p-3.5">
              <ProgressBar
                phase={progress.phase}
                percent={progress.percent}
                processed={progressProcessed}
                total={progressTotal}
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!isParsing && previewRows.length > 0 && (
            <>
              {fileType === "xhb" && xhbParsed ? (
                <XhbImportControls
                  xhbAccountFilterId={xhbAccountFilterId}
                  xhbParsed={xhbParsed}
                  selectedXhbAccount={selectedXhbAccount}
                  isCommitting={isCommitting}
                  isParsing={isParsing}
                  preserveExisting={preserveExistingXhbCategories}
                  importCategoriesAndRules={importXhbCategoriesAndRules}
                  onAccountFilterChange={handleXhbAccountFilter}
                  onFlipSigns={toggleFlipSigns}
                  onTogglePreserve={(checked) => {
                    setPreserveExistingXhbCategories(checked);
                    reapplyXhbOptions(checked, importXhbCategoriesAndRules);
                  }}
                  onToggleImportConfig={(checked) => {
                    setImportXhbCategoriesAndRules(checked);
                    reapplyXhbOptions(preserveExistingXhbCategories, checked);
                  }}
                />
              ) : (
                <AccountImportControls
                  dateColId={dateColId}
                  descColId={descColId}
                  amountColId={amountColId}
                  typeColId={typeColId}
                  isCommitting={isCommitting}
                  isCreatingNewAccount={isCreatingNewAccount}
                  missingRequiredAccount={missingRequiredAccount}
                  selectedAccountOption={selectedAccountOption}
                  newAccountName={newAccountName}
                  suggestedAccountHint={suggestedAccountHint}
                  existingAccounts={existingAccounts}
                  canMapColumns={
                    (fileType === "csv" || fileType === "xlsx") &&
                    csvResults.length > 0 &&
                    csvMapping !== null
                  }
                  showColumnMapper={showColumnMapper}
                  csvResults={csvResults}
                  csvMapping={csvMapping}
                  onAccountSelectChange={handleAccountSelectChange}
                  onNewAccountNameChange={handleNewAccountNameChange}
                  onFlipSigns={toggleFlipSigns}
                  onToggleColumnMapper={() => setShowColumnMapper((v) => !v)}
                  onMappingChange={handleMappingChange}
                />
              )}

              <ImportSummaryStrip
                summaryHeadline={summaryHeadline}
                filteredCount={filteredRows.length}
                isXhb={fileType === "xhb"}
                stats={stats}
                isCommitting={isCommitting}
                onSelectAll={() =>
                  setPreviewRows((prev) =>
                    prev.map((r) => ({ ...r, selected: true })),
                  )
                }
                onSkipDuplicates={() =>
                  setPreviewRows((prev) =>
                    prev.map((r) => ({ ...r, selected: !r.isDuplicate })),
                  )
                }
              />

              <ImportPreviewList
                rows={displayedSlice}
                totalFilteredCount={filteredRows.length}
                selectedCount={stats.selectedCount}
                categories={effectivePreviewCategories}
                currency={currency}
                isCommitting={isCommitting}
                onToggleRow={(tempId, selected) =>
                  setPreviewRows((prev) =>
                    prev.map((r) =>
                      r.tempId === tempId ? { ...r, selected } : r,
                    ),
                  )
                }
                onChangeRowCategory={(tempId, catId) =>
                  setPreviewRows((prev) =>
                    prev.map((r) =>
                      r.tempId === tempId
                        ? { ...r, suggestedCategoryId: catId }
                        : r,
                    ),
                  )
                }
                onShowMore={() => setDisplayLimit((cur) => cur + 200)}
              />
            </>
          )}
        </div>

        <ImportModalFooter
          isBusy={isBusy}
          isCommitting={isCommitting}
          selectedCount={stats.selectedCount}
          missingRequiredAccount={missingRequiredAccount}
          onClose={handleClose}
          onConfirm={handleConfirmImport}
        />
      </div>
    </div>
  );
}
