import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileInput,
  FileSpreadsheet,
  Loader2,
  X,
} from 'lucide-react';
import {
  CategorizationRule,
  Category,
  ParsedImportRow,
  Transaction,
} from '../types/finance';
import {
  buildRowsFromCsvAsync,
  createImportHash,
  CsvColumnMapping,
  CsvParseResult,
  detectCsvStructureAsync,
  detectXlsxStructureAsync,
  ImportProgress,
  parseQfxFileAsync,
} from '../utils/importers';
import {
  HomeBankParsedFile,
  parseHomeBankXhbFileAsync,
  reapplyXhbCategorizationAsync,
} from '../utils/homebank';
import { formatCurrency } from '../utils/defaults';
import { CategorySelect } from './CategorySelect';
import { ProgressBar } from './TaskProgressOverlay';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from './modalStyles';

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
    onProgress?: (progress: ImportProgress) => void
  ) => Promise<void> | void;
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [fileNames, setFileNames] = useState<string[]>([]);
  const [fileType, setFileType] = useState<'csv' | 'xlsx' | 'ofx' | 'qfx' | 'xhb' | null>(null);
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
  const [importXhbCategoriesAndRules, setImportXhbCategoriesAndRules] = useState(true);
  const [preserveExistingXhbCategories, setPreserveExistingXhbCategories] = useState(true);
  const [selectedXhbAccount, setSelectedXhbAccount] = useState<string>('all');
  const [displayLimit, setDisplayLimit] = useState(100);

  // Parsed rows preview
  const [selectedAccountOption, setSelectedAccountOption] = useState<string>('');
  const [newAccountName, setNewAccountName] = useState<string>('');
  const [suggestedAccountHint, setSuggestedAccountHint] = useState<string>('');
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

  const isCreatingNewAccount = selectedAccountOption === '__new__';
  const resolvedAccount = isCreatingNewAccount
    ? newAccountName.trim()
    : selectedAccountOption.trim();

  const abortOngoingParse = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  useEffect(() => abortOngoingParse, []);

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
    setSelectedXhbAccount('all');
    setDisplayLimit(100);
    setSelectedAccountOption('');
    setNewAccountName('');
    setSuggestedAccountHint('');
    setPreviewRows([]);
    setShowColumnMapper(false);
  };

  const handleClose = () => {
    if (isCommitting) return;
    resetState();
    onClose();
  };

  const isExcelFile = (file: File): boolean => {
    const nameLower = file.name.toLowerCase();
    return nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls');
  };

  const classifyFileType = (
    file: File,
    text?: string
  ): 'csv' | 'xlsx' | 'ofx' | 'qfx' | 'xhb' => {
    const nameLower = file.name.toLowerCase();
    if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
      return 'xlsx';
    }
    if (nameLower.endsWith('.xhb') || (text && text.includes('<homebank'))) {
      return 'xhb';
    }
    if (nameLower.endsWith('.ofx')) {
      return 'ofx';
    }
    if (nameLower.endsWith('.qfx') || (text && text.includes('<OFX>'))) {
      return 'qfx';
    }
    if (nameLower.endsWith('.csv') || nameLower.endsWith('.txt')) {
      return 'csv';
    }
    throw new Error(
      `Unsupported file "${file.name}". Please upload .csv, .xlsx, .ofx, .qfx, or .xhb files.`
    );
  };

  const areCsvHeadersCompatible = (a: CsvParseResult, b: CsvParseResult): boolean => {
    if (a.format !== b.format || a.headers.length !== b.headers.length) return false;
    return a.headers.every(
      (header, idx) => header.trim().toLowerCase() === b.headers[idx].trim().toLowerCase()
    );
  };

  const rebuildCsvPreview = async (
    parsedList: CsvParseResult[],
    mapping: CsvColumnMapping,
    acct: string,
    signal?: AbortSignal,
    basePercent = 45,
    source: 'csv' | 'xlsx' = 'csv'
  ) => {
    const allRows: ParsedImportRow[] = [];
    const seenBatchHashes = new Set<string>();
    const totalFiles = Math.max(1, parsedList.length);

    for (let fileIdx = 0; fileIdx < parsedList.length; fileIdx += 1) {
      if (signal?.aborted) throw new DOMException('Import cancelled', 'AbortError');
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
            Math.round(sliceStart + ((p.percent - basePercent) / Math.max(1, 100 - basePercent)) * sliceSpan)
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
        source
      );

      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const isBatchDup = seenBatchHashes.has(row.importHash);
        if (!isBatchDup) {
          seenBatchHashes.add(row.importHash);
        }
        if (isBatchDup && !row.isDuplicate) {
          allRows.push({ ...row, isDuplicate: true, selected: false });
        } else {
          allRows.push(row);
        }
      }
    }

    setPreviewRows(allRows);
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
    setSelectedAccountOption('');
    setNewAccountName('');
    setSuggestedAccountHint('');
    setFileNames(files.map((f) => f.name));
    setProgress({
      phase: files.length > 1 ? `Reading ${files.length} files…` : `Reading ${files[0].name}…`,
      processed: 0,
      total: 100,
      percent: 2,
    });

    try {
      const loaded: {
        file: File;
        text?: string;
        buffer?: ArrayBuffer;
        kind: 'csv' | 'xlsx' | 'ofx' | 'qfx' | 'xhb';
      }[] = [];

      for (let i = 0; i < files.length; i += 1) {
        if (controller.signal.aborted) return;
        const file = files[i];
        if (isExcelFile(file)) {
          const buffer = await file.arrayBuffer();
          if (controller.signal.aborted) return;
          loaded.push({ file, buffer, kind: 'xlsx' });
        } else {
          const text = await file.text();
          if (controller.signal.aborted) return;
          const kind = classifyFileType(file, text);
          loaded.push({ file, text, kind });
        }
      }

      const primaryKind = loaded[0].kind;
      const isBankGroup = (k: typeof primaryKind) => k === 'ofx' || k === 'qfx';
      const compatible = loaded.every((item) =>
        isBankGroup(primaryKind) ? isBankGroup(item.kind) : item.kind === primaryKind
      );
      if (!compatible) {
        throw new Error(
          'All selected files must be the same format (all CSV, all Excel, or all OFX/QFX) to import together.'
        );
      }

      if (primaryKind === 'xhb' && loaded.length > 1) {
        throw new Error(
          'Multiple files are only supported for CSV, Excel (.xlsx), or OFX/QFX statements. Please select one HomeBank (.xhb) file at a time.'
        );
      }

      if (primaryKind === 'xhb') {
        const text = loaded[0].text ?? '';
        setFileType('xhb');
        setImportXhbCategoriesAndRules(true);
        setPreserveExistingXhbCategories(true);
        const parsed = await parseHomeBankXhbFileAsync(
          text,
          existingTransactions,
          rules,
          categories,
          (p) => setProgress(p),
          controller.signal,
          { preserveExistingCategories: true }
        );
        if (controller.signal.aborted) return;
        setXhbParsed(parsed);
        setSelectedXhbAccount('all');
        setDisplayLimit(100);
        setPreviewRows(parsed.rows);
      } else if (primaryKind === 'ofx' || primaryKind === 'qfx') {
        setFileType(primaryKind);
        const allRows: ParsedImportRow[] = [];
        const seenBatchHashes = new Set<string>();
        let firstSuggestedAccount = '';

        for (let idx = 0; idx < loaded.length; idx += 1) {
          if (controller.signal.aborted) return;
          const { file, text = '', kind } = loaded[idx];
          const parsedBank = await parseQfxFileAsync(
            text,
            undefined,
            existingTransactions,
            rules,
            categories,
            (p) =>
              setProgress({
                ...p,
                phase:
                  loaded.length > 1
                    ? `Parsing ${file.name} (${idx + 1}/${loaded.length})…`
                    : p.phase,
                percent: Math.min(
                  99,
                  Math.round(((idx + p.percent / 100) / loaded.length) * 100)
                ),
              }),
            controller.signal,
            kind === 'ofx' ? 'ofx' : 'qfx'
          );
          if (controller.signal.aborted) return;
          if (!firstSuggestedAccount) {
            firstSuggestedAccount = parsedBank.suggestedAccount;
          }
          for (let i = 0; i < parsedBank.rows.length; i += 1) {
            const row = parsedBank.rows[i];
            const fallbackHash = createImportHash(row.date, row.amount, row.description);
            const isBatchDup =
              seenBatchHashes.has(row.importHash) || seenBatchHashes.has(fallbackHash);
            seenBatchHashes.add(row.importHash);
            seenBatchHashes.add(fallbackHash);
            allRows.push({
              ...row,
              account: '',
              isDuplicate: row.isDuplicate || isBatchDup,
              selected: row.selected && !isBatchDup,
            });
          }
        }

        setSuggestedAccountHint(firstSuggestedAccount);
        setPreviewRows(allRows);
      } else if (primaryKind === 'xlsx') {
        setFileType('xlsx');
        const parsedList: CsvParseResult[] = [];
        for (let idx = 0; idx < loaded.length; idx += 1) {
          if (controller.signal.aborted) return;
          const { file, buffer } = loaded[idx];
          if (!buffer) continue;
          const parsed = await detectXlsxStructureAsync(
            buffer,
            (p) =>
              setProgress({
                ...p,
                phase:
                  loaded.length > 1
                    ? `Reading ${file.name} (${idx + 1}/${loaded.length})…`
                    : p.phase,
                percent: Math.min(45, Math.round(((idx + p.percent / 45) / loaded.length) * 45)),
              }),
            controller.signal
          );
          if (controller.signal.aborted) return;
          if (parsedList.length > 0 && !areCsvHeadersCompatible(parsedList[0], parsed)) {
            throw new Error(
              `File "${file.name}" does not match the columns of "${loaded[0].file.name}". Please select Excel files with the same format.`
            );
          }
          parsedList.push(parsed);
        }

        const primary = parsedList[0];
        setCsvResults(parsedList);
        setCsvMapping(primary.detectedMapping);
        setSuggestedAccountHint(
          loaded[0].file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Bank Account'
        );
        await rebuildCsvPreview(
          parsedList,
          primary.detectedMapping,
          '',
          controller.signal,
          45,
          'xlsx'
        );
      } else {
        setFileType('csv');
        const parsedList: CsvParseResult[] = [];
        for (let idx = 0; idx < loaded.length; idx += 1) {
          if (controller.signal.aborted) return;
          const { file, text = '' } = loaded[idx];
          const parsed = await detectCsvStructureAsync(
            text,
            (p) =>
              setProgress({
                ...p,
                phase:
                  loaded.length > 1
                    ? `Reading ${file.name} (${idx + 1}/${loaded.length})…`
                    : p.phase,
                percent: Math.min(45, Math.round(((idx + p.percent / 45) / loaded.length) * 45)),
              }),
            controller.signal
          );
          if (controller.signal.aborted) return;
          if (parsedList.length > 0 && !areCsvHeadersCompatible(parsedList[0], parsed)) {
            throw new Error(
              `File "${file.name}" does not match the CSV columns of "${loaded[0].file.name}". Please select CSV files with the same format.`
            );
          }
          parsedList.push(parsed);
        }

        const primary = parsedList[0];
        setCsvResults(parsedList);
        setCsvMapping(primary.detectedMapping);
        setSuggestedAccountHint(
          primary.format === 'wealthsimple'
            ? 'Wealthsimple Cash'
            : loaded[0].file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Bank Account'
        );
        await rebuildCsvPreview(
          parsedList,
          primary.detectedMapping,
          '',
          controller.signal,
          45,
          'csv'
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to parse the selected file(s).');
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
    e.target.value = '';
  };

  const applyAccountToPreviewRows = (acct: string) => {
    const trimmed = acct.trim();
    setPreviewRows((prev) => prev.map((r) => ({ ...r, account: trimmed })));
  };

  const handleAccountSelectChange = (option: string) => {
    setSelectedAccountOption(option);
    if (option === '__new__') {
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
      const source = fileType === 'xlsx' ? 'xlsx' : 'csv';
      await rebuildCsvPreview(csvResults, next, resolvedAccount, controller.signal, 0, source);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Unable to re-map columns.');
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
    if ((fileType === 'csv' || fileType === 'xlsx') && csvResults.length > 0 && csvMapping) {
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
    if (fileType !== 'xhb' || selectedXhbAccount === 'all' || !xhbParsed) {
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
    if (fileType === 'xhb' && importXhbCategoriesAndRules && xhbParsed?.categories.length) {
      return xhbParsed.categories;
    }
    return categories;
  }, [fileType, importXhbCategoriesAndRules, xhbParsed, categories]);

  const reapplyXhbOptions = async (
    nextPreserve: boolean,
    nextImportConfig: boolean
  ) => {
    if (!xhbParsed || previewRows.length === 0) return;
    abortOngoingParse();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsParsing(true);
    setError(null);
    try {
      const targetCategories =
        nextImportConfig && xhbParsed.categories.length > 0
          ? xhbParsed.categories
          : categories;
      const targetRules =
        nextImportConfig && xhbParsed.rules.length > 0
          ? xhbParsed.rules
          : rules;

      const updated = await reapplyXhbCategorizationAsync(
        previewRows,
        targetRules,
        targetCategories,
        nextPreserve,
        (p) => setProgress(p),
        controller.signal
      );
      if (controller.signal.aborted) return;
      setPreviewRows(updated);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Unable to update categories.');
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsParsing(false);
        setProgress(null);
      }
    }
  };

  const stats = useMemo(() => {
    let selectedCount = 0;
    let duplicates = 0;
    let autoMatched = 0;
    let ruleMatched = 0;
    let fromSource = 0;
    for (let i = 0; i < previewRows.length; i += 1) {
      const r = previewRows[i];
      if (r.isDuplicate) duplicates += 1;
      if (r.selected) {
        selectedCount += 1;
        if (r.suggestedCategoryId !== null) {
          autoMatched += 1;
          if (r.matchedRuleId) ruleMatched += 1;
          else if (r.sourceCategoryId) fromSource += 1;
        }
      }
    }
    return {
      total: previewRows.length,
      selectedCount,
      duplicates,
      autoMatched,
      ruleMatched,
      fromSource,
    };
  }, [previewRows]);

  const requiresAccountSelection = previewRows.length > 0 && fileType !== 'xhb';
  const missingRequiredAccount = requiresAccountSelection && !resolvedAccount;

  const handleConfirmImport = async () => {
    if (stats.selectedCount === 0 || missingRequiredAccount || isCommitting || isParsing) return;
    setIsCommitting(true);
    setProgress({
      phase: `Preparing ${stats.selectedCount.toLocaleString()} transactions…`,
      processed: 0,
      total: stats.selectedCount,
      percent: 0,
    });

    try {
      const selected = previewRows.filter((r) => r.selected);
      if (fileType === 'xhb' && importXhbCategoriesAndRules && xhbParsed) {
        await onImport(
          selected,
          {
            categories: xhbParsed.categories,
            rules: xhbParsed.rules,
          },
          (p) => setProgress(p)
        );
      } else {
        const stamped = selected.map((r) => ({ ...r, account: resolvedAccount }));
        await onImport(stamped, undefined, (p) => setProgress(p));
      }
      resetState();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete import.');
      setIsCommitting(false);
      setProgress(null);
    }
  };

  if (!open) return null;

  const isBusy = isParsing || isCommitting;

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCommitting) handleClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-4xl`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_BLUE}>
              <FileInput className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="import-modal-title" className={MODAL_TITLE}>
                Import Data
              </h2>
              <p className={MODAL_SUBTITLE}>
                Supports CSV, Excel (.xlsx), bank OFX / QFX, and HomeBank (.xhb) files (multiple CSV, Excel, or OFX/QFX files allowed for one account)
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

        {/* Body */}
        <div className={`${MODAL_BODY} space-y-3`}>
          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isBusy) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (isBusy) return;
              const files = Array.from(e.dataTransfer.files ?? []);
              if (files.length > 0) processFiles(files);
            }}
            className={`border-2 border-dashed rounded-xl ${
              previewRows.length > 0 || isBusy
                ? 'p-3 flex flex-wrap items-center justify-between gap-2 text-left'
                : 'p-5 text-center'
            } transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".csv,.xlsx,.xls,.ofx,.qfx,.xhb,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className={previewRows.length > 0 || isBusy ? 'flex items-center gap-2.5 min-w-0 flex-1' : ''}>
              <div
                className={`w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0 ${
                  previewRows.length > 0 || isBusy ? '' : 'mx-auto'
                }`}
              >
                {fileNames.length > 0 ? <FileSpreadsheet className="w-4 h-4" /> : <FileInput className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p
                  title={fileNames.join(', ')}
                  className={`${
                    previewRows.length > 0 || isBusy ? 'text-xs' : 'mt-2 text-sm'
                  } font-medium text-slate-900 dark:text-slate-100 truncate`}
                >
                  {fileNames.length === 0
                    ? 'Choose CSV, Excel (.xlsx), OFX / QFX, or HomeBank (.xhb) file(s)'
                    : fileNames.length === 1
                    ? fileNames[0]
                    : `${fileNames.length} files selected (${fileNames.join(', ')})`}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Drag and drop here, or browse — select multiple CSV, Excel, or OFX/QFX files of the same format for one account
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isCommitting}
              onClick={() => fileInputRef.current?.click()}
              className={`${
                previewRows.length > 0 || isBusy
                  ? 'min-h-[34px] px-3 py-1.5 text-xs'
                  : 'mt-3 min-h-[38px] px-4 py-1.5 text-xs'
              } rounded-xl font-medium bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap`}
            >
              {fileNames.length > 0 ? 'Choose Different File(s)' : 'Browse Files'}
            </button>
          </div>

          {/* Non-blocking Progress Bar */}
          {isBusy && progress && (
            <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-xl p-3.5">
              <ProgressBar
                phase={progress.phase}
                percent={progress.percent}
                processed={
                  progress.total > 0 && progress.total !== 100
                    ? progress.processed
                    : undefined
                }
                total={
                  progress.total > 0 && progress.total !== 100
                    ? progress.total
                    : undefined
                }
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
              {/* Controls */}
              {fileType === 'xhb' && xhbParsed ? (
                <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        Filter by Account:
                      </label>
                      <select
                        value={selectedXhbAccount}
                        disabled={isCommitting}
                        onChange={(e) => handleXhbAccountFilter(e.target.value)}
                        className="min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="all">All Accounts ({xhbParsed.rows.length.toLocaleString()} transactions)</option>
                        {xhbParsed.accounts
                          .filter((a) => a.count > 0)
                          .map((acc) => (
                            <option key={acc.key} value={acc.key}>
                              {acc.name} ({acc.count.toLocaleString()})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isCommitting}
                        onClick={toggleFlipSigns}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                      >
                        Invert Signs (±)
                      </button>
                    </div>
                  </div>

                  {/* Category & Rule sync and overwrite options */}
                  <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isCommitting || isParsing}
                        checked={preserveExistingXhbCategories}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPreserveExistingXhbCategories(checked);
                          reapplyXhbOptions(checked, importXhbCategoriesAndRules);
                        }}
                        className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
                      />
                      <span>
                        Keep categories already set in this .xhb file (only auto-categorize uncategorized transactions)
                      </span>
                    </label>

                    {xhbParsed.categories.length > 0 && (
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isCommitting || isParsing}
                          checked={importXhbCategoriesAndRules}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setImportXhbCategoriesAndRules(checked);
                            reapplyXhbOptions(preserveExistingXhbCategories, checked);
                          }}
                          className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
                        />
                        <span>
                          Also import categories ({xhbParsed.categories.length}) and auto-assign automation rules ({xhbParsed.rules.length}) from this HomeBank file
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                  <div className={isCreatingNewAccount ? 'sm:col-span-4' : 'sm:col-span-6'}>
                    <label
                      htmlFor="import-account-select"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Account
                    </label>
                    <select
                      id="import-account-select"
                      disabled={isCommitting}
                      value={selectedAccountOption}
                      onChange={(e) => handleAccountSelectChange(e.target.value)}
                      className={`w-full min-h-[42px] bg-white dark:bg-[#1B2329] border rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
                        missingRequiredAccount && !isCreatingNewAccount
                          ? 'border-amber-400 dark:border-amber-600'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <option value="">Select an account...</option>
                      {existingAccounts.map((acc) => (
                        <option key={acc} value={acc}>
                          {acc}
                        </option>
                      ))}
                      <option value="__new__">+ Create new account...</option>
                    </select>
                  </div>

                  {isCreatingNewAccount && (
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="import-new-account-input"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                      >
                        New Account Name
                      </label>
                      <input
                        id="import-new-account-input"
                        type="text"
                        autoFocus
                        disabled={isCommitting}
                        value={newAccountName}
                        onChange={(e) => handleNewAccountNameChange(e.target.value)}
                        placeholder={
                          suggestedAccountHint
                            ? `e.g., ${suggestedAccountHint}`
                            : 'e.g., Wealthsimple Cash, Visa'
                        }
                        className={`w-full min-h-[42px] bg-white dark:bg-[#1B2329] border rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
                          missingRequiredAccount
                            ? 'border-amber-400 dark:border-amber-600'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                    </div>
                  )}

                  <div
                    className={`${
                      isCreatingNewAccount ? 'sm:col-span-4' : 'sm:col-span-6'
                    } flex flex-wrap items-center justify-start sm:justify-end gap-2`}
                  >
                    <button
                      type="button"
                      disabled={isCommitting}
                      onClick={toggleFlipSigns}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      Invert Signs (±)
                    </button>

                    {(fileType === 'csv' || fileType === 'xlsx') && csvResults.length > 0 && csvMapping && (
                      <button
                        type="button"
                        disabled={isCommitting}
                        onClick={() => setShowColumnMapper((v) => !v)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                      >
                        {showColumnMapper ? 'Hide Column Map' : 'Map Columns'}
                      </button>
                    )}
                  </div>

                  {showColumnMapper && (fileType === 'csv' || fileType === 'xlsx') && csvResults.length > 0 && csvMapping && (
                    <div className="sm:col-span-12 pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Date Column
                        </label>
                        <select
                          value={csvMapping.dateCol}
                          onChange={(e) => handleMappingChange({ dateCol: Number(e.target.value) })}
                          className="w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                        >
                          {csvResults[0].headers.map((h, i) => (
                            <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Description Column
                        </label>
                        <select
                          value={csvMapping.descriptionCol}
                          onChange={(e) => handleMappingChange({ descriptionCol: Number(e.target.value) })}
                          className="w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                        >
                          {csvResults[0].headers.map((h, i) => (
                            <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Amount Column
                        </label>
                        <select
                          value={csvMapping.amountCol}
                          onChange={(e) => handleMappingChange({ amountCol: Number(e.target.value) })}
                          className="w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                        >
                          <option value={-1}>Split Debit / Credit</option>
                          {csvResults[0].headers.map((h, i) => (
                            <option key={i} value={i}>{h}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Type / Meta (Optional)
                        </label>
                        <select
                          value={csvMapping.typeCol}
                          onChange={(e) => handleMappingChange({ typeCol: Number(e.target.value) })}
                          className="w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                        >
                          <option value={-1}>None</option>
                          {csvResults[0].headers.map((h, i) => (
                            <option key={i} value={i}>{h}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Summary strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {fileType === 'xhb'
                      ? `HomeBank file parsed (${xhbParsed?.accounts.length || 0} accounts)`
                      : fileType === 'xlsx'
                      ? fileNames.length > 1
                        ? `${fileNames.length} Excel files parsed`
                        : 'Excel (.xlsx) parsed'
                      : fileType === 'csv' && csvResults[0]?.format === 'wealthsimple'
                      ? fileNames.length > 1
                        ? `${fileNames.length} WealthSimple CSV files detected`
                        : 'WealthSimple CSV detected'
                      : fileType === 'ofx' || fileType === 'qfx'
                      ? fileNames.length > 1
                        ? `${fileNames.length} OFX / QFX statements parsed`
                        : `${fileType.toUpperCase()} statement parsed`
                      : fileNames.length > 1
                      ? `${fileNames.length} CSV files parsed`
                      : 'CSV parsed'}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{filteredRows.length.toLocaleString()} transactions</span>
                  <span>·</span>
                  <span className="text-blue-600 dark:text-blue-400 font-medium">
                    {fileType === 'xhb'
                      ? `${stats.fromSource.toLocaleString()} from .xhb · ${stats.ruleMatched.toLocaleString()} rule-matched`
                      : `${stats.autoMatched.toLocaleString()} auto-categorized`}
                  </span>
                  {stats.duplicates > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        {stats.duplicates.toLocaleString()} duplicate(s) skipped by default
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isCommitting}
                    onClick={() =>
                      setPreviewRows((prev) => prev.map((r) => ({ ...r, selected: true })))
                    }
                    className="text-blue-600 dark:text-blue-400 hover:underline font-medium disabled:opacity-40"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    disabled={isCommitting}
                    onClick={() =>
                      setPreviewRows((prev) =>
                        prev.map((r) => ({ ...r, selected: !r.isDuplicate }))
                      )
                    }
                    className="text-slate-600 dark:text-slate-400 hover:underline disabled:opacity-40"
                  >
                    Skip duplicates
                  </button>
                </div>
              </div>

              {/* Preview list */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar">
                  {displayedSlice.map((row) => (
                    <div
                      key={row.tempId}
                      className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 transition-colors ${
                        row.selected
                          ? 'bg-white dark:bg-[#161D22]'
                          : 'bg-slate-50/70 dark:bg-slate-900/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          disabled={isCommitting}
                          checked={row.selected}
                          onChange={(e) =>
                            setPreviewRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, selected: e.target.checked }
                                  : r
                              )
                            )
                          }
                          className="mt-1 sm:mt-0 w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums">{row.date}</span>
                            <span>·</span>
                            <span
                              className={`truncate max-w-[140px] font-medium ${
                                row.account
                                  ? 'text-blue-700 dark:text-blue-300'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {row.account || 'No account selected'}
                            </span>
                            {row.isDuplicate && (
                              <>
                                <span>·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Already in ledger
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {row.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-6 sm:pl-0">
                        <CategorySelect
                          categories={effectivePreviewCategories}
                          value={row.suggestedCategoryId}
                          onChange={(catId) =>
                            setPreviewRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, suggestedCategoryId: catId }
                                  : r
                              )
                            )
                          }
                          className="text-xs py-1 max-w-[180px]"
                          ariaLabel={`Category for ${row.description}`}
                        />
                        <span
                          className={`font-mono tabular-nums text-xs font-semibold text-right min-w-[78px] ${
                            row.amount > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {formatCurrency(row.amount, currency, { showPlus: true })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {filteredRows.length > displayedSlice.length && (
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>
                      Displaying {displayedSlice.length.toLocaleString()} of{' '}
                      {filteredRows.length.toLocaleString()} transactions (all{' '}
                      {stats.selectedCount.toLocaleString()} selected will be imported)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDisplayLimit((cur) => cur + 200)}
                      className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                    >
                      Show more
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className={MODAL_FOOTER}>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
            {!isBusy && stats.selectedCount > 0 && (
              missingRequiredAccount ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    Select an existing account or create a new account above
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    Ready to import {stats.selectedCount.toLocaleString()} transaction(s)
                  </span>
                </>
              )
            )}
          </div>
          <div className="flex items-center justify-end gap-2 ml-auto">
            <button
              type="button"
              disabled={isCommitting}
              onClick={handleClose}
              className={`${MODAL_SECONDARY_BTN} disabled:opacity-40`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isBusy || stats.selectedCount === 0 || missingRequiredAccount}
              onClick={handleConfirmImport}
              className={`${MODAL_PRIMARY_BTN} whitespace-nowrap inline-flex items-center gap-1.5`}
            >
              {isCommitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Importing…
                </>
              ) : (
                `Import ${stats.selectedCount > 0 ? `${stats.selectedCount.toLocaleString()} Transactions` : ''}`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
