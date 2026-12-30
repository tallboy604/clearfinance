import {
  AccountType,
  CashflowChecklistUseCase,
  CashflowSetupChecklistState,
  ChecklistButtonPosition,
  LedgerDocument,
  Tag,
  Transaction,
} from '../types/finance';
import {
  createEmptyLedger,
  generateId,
  isAccountType,
  normalizePageSize,
} from '../utils/defaults';
import { downloadBlobFile } from '../utils/download';
import { normalizeTagName, TAG_COLOR_PALETTE } from '../utils/tags';
import { normalizeExportSettings } from '../utils/transactionExport';
import { SLICE_BUDGET_MS, yieldToMain } from '../utils/importers';
import type { TaskProgressCallback } from '../components/TaskProgressOverlay';
import {
  canUseNativeOpenPicker,
  canUseNativeSavePicker,
  isTopLevelWindow,
  LocalFileHandle,
  openJsonDocumentWithNativePicker,
  readFileTextWithProgress,
  SavedLocalFileResult,
  saveJsonDocumentToLocalFile,
} from './localFileTransport';

export {
  canUseNativeOpenPicker,
  canUseNativeSavePicker,
  isTopLevelWindow,
  readFileTextWithProgress,
};
export type { LocalFileHandle, SavedLocalFileResult };

export const DEFAULT_LEDGER_FILENAME = 'my-cashflow.ccf.json';
export const LEDGER_FILE_EXTENSION = '.ccf.json';
export const LEDGER_FILE_DESCRIPTION = 'Ledger Backup';
const COMPACT_THRESHOLD_BYTES = 2 * 1024 * 1024;

function normalizeTagList(obj: Partial<LedgerDocument>): {
  normalizedTags: Tag[];
  seenTagIds: Set<string>;
  tagIdByLowerName: Map<string, string>;
} {
  const normalizedTags: Tag[] = [];
  const seenTagIds = new Set<string>();
  const tagIdByLowerName = new Map<string, string>();

  if (Array.isArray(obj.tags)) {
    for (let i = 0; i < obj.tags.length; i += 1) {
      const rawTag = obj.tags[i] as Partial<Tag> | null | undefined;
      if (!rawTag || typeof rawTag !== 'object') continue;
      const name = typeof rawTag.name === 'string' ? normalizeTagName(rawTag.name) : '';
      if (!name) continue;
      const id =
        typeof rawTag.id === 'string' && rawTag.id.trim()
          ? rawTag.id.trim()
          : generateId('tag');
      if (seenTagIds.has(id)) continue;
      seenTagIds.add(id);
      const lowerName = name.toLowerCase();
      if (!tagIdByLowerName.has(lowerName)) {
        tagIdByLowerName.set(lowerName, id);
      }
      normalizedTags.push({
        id,
        name,
        ...(typeof rawTag.color === 'string' && rawTag.color.trim()
          ? { color: rawTag.color.trim() }
          : {}),
        sortOrder:
          typeof rawTag.sortOrder === 'number' && Number.isFinite(rawTag.sortOrder)
            ? rawTag.sortOrder
            : normalizedTags.length + 1,
      });
    }
  }

  return { normalizedTags, seenTagIds, tagIdByLowerName };
}

function normalizeSingleTransaction(
  rawTx: Transaction,
  normalizedTags: Tag[],
  seenTagIds: Set<string>,
  tagIdByLowerName: Map<string, string>
): Transaction {
  const txRecord = rawTx as Transaction & { tags?: unknown };
  const resolvedTagIds: string[] = [];
  const txSeen = new Set<string>();

  if (Array.isArray(txRecord.tagIds)) {
    for (const rawId of txRecord.tagIds) {
      if (typeof rawId !== 'string') continue;
      const trimmedId = rawId.trim();
      if (!trimmedId || txSeen.has(trimmedId)) continue;
      txSeen.add(trimmedId);
      resolvedTagIds.push(trimmedId);
      if (!seenTagIds.has(trimmedId)) {
        seenTagIds.add(trimmedId);
        normalizedTags.push({
          id: trimmedId,
          name: trimmedId,
          color: TAG_COLOR_PALETTE[normalizedTags.length % TAG_COLOR_PALETTE.length],
          sortOrder: normalizedTags.length + 1,
        });
      }
    }
  } else if (Array.isArray(txRecord.tags)) {
    for (const rawName of txRecord.tags) {
      if (typeof rawName !== 'string') continue;
      const name = normalizeTagName(rawName);
      if (!name) continue;
      const lower = name.toLowerCase();
      let id = tagIdByLowerName.get(lower);
      if (!id) {
        id = generateId('tag');
        seenTagIds.add(id);
        tagIdByLowerName.set(lower, id);
        normalizedTags.push({
          id,
          name,
          color: TAG_COLOR_PALETTE[normalizedTags.length % TAG_COLOR_PALETTE.length],
          sortOrder: normalizedTags.length + 1,
        });
      }
      if (!txSeen.has(id)) {
        txSeen.add(id);
        resolvedTagIds.push(id);
      }
    }
  }

  if (resolvedTagIds.length > 0) {
    return { ...rawTx, tagIds: resolvedTagIds };
  }
  if ('tagIds' in rawTx && rawTx.tagIds !== undefined) {
    const clone = { ...rawTx };
    delete clone.tagIds;
    return clone;
  }
  return rawTx;
}

function finalizeNormalizedLedger(
  obj: Partial<LedgerDocument>,
  fallback: LedgerDocument,
  normalizedTags: Tag[],
  normalizedTransactions: Transaction[]
): LedgerDocument {
  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    currency: typeof obj.currency === 'string' && obj.currency ? obj.currency : 'CAD',
    categories:
      Array.isArray(obj.categories) && obj.categories.length > 0
        ? obj.categories
        : fallback.categories,
    tags: normalizedTags,
    rules: Array.isArray(obj.rules) ? obj.rules : fallback.rules,
    transactions: normalizedTransactions,
    closedAccounts: Array.isArray(obj.closedAccounts) ? obj.closedAccounts : [],
    accountTypes: (() => {
      const normalized: Record<string, AccountType> = {};
      if (
        obj.accountTypes &&
        typeof obj.accountTypes === 'object' &&
        !Array.isArray(obj.accountTypes)
      ) {
        for (const [acct, rawType] of Object.entries(obj.accountTypes)) {
          if (acct && isAccountType(rawType)) {
            normalized[acct] = rawType;
          }
        }
      }
      return normalized;
    })(),
    accountNumbers: (() => {
      const normalized: Record<string, string> = {};
      if (
        obj.accountNumbers &&
        typeof obj.accountNumbers === 'object' &&
        !Array.isArray(obj.accountNumbers)
      ) {
        for (const [acct, rawNum] of Object.entries(obj.accountNumbers)) {
          if (acct && typeof rawNum === 'string' && rawNum.trim()) {
            normalized[acct] = rawNum.trim();
          }
        }
      }
      return normalized;
    })(),
    customAccounts: Array.isArray(obj.customAccounts)
      ? obj.customAccounts.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [],
    ...(typeof obj.darkMode === 'boolean' ? { darkMode: obj.darkMode } : {}),
    pageSize: normalizePageSize(obj.pageSize),
    ignoredDuplicatePairs: Array.isArray(obj.ignoredDuplicatePairs)
      ? Array.from(
          new Set(
            obj.ignoredDuplicatePairs
              .filter((k): k is string => typeof k === 'string')
              .map((k) => k.trim())
              .filter((k) => k.length > 0)
          )
        )
      : [],
    ...(obj.exportSettings !== undefined
      ? { exportSettings: normalizeExportSettings(obj.exportSettings) }
      : {}),
    ...(normalizeCashflowSetupChecklist(obj.setupChecklist)
      ? { setupChecklist: normalizeCashflowSetupChecklist(obj.setupChecklist) }
      : {}),
  };
}

function normalizeCashflowSetupChecklist(
  raw: unknown
): CashflowSetupChecklistState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Partial<CashflowSetupChecklistState>;
  const checkedIds = Array.isArray(obj.checkedIds)
    ? Array.from(
        new Set(
          obj.checkedIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter((id) => id.length > 0)
        )
      )
    : [];
  const uncheckedAutoIds = Array.isArray(obj.uncheckedAutoIds)
    ? Array.from(
        new Set(
          obj.uncheckedAutoIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter((id) => id.length > 0)
        )
      )
    : [];
  const bannerDismissed = typeof obj.bannerDismissed === 'boolean' ? obj.bannerDismissed : undefined;
  const buttonHidden = typeof obj.buttonHidden === 'boolean' ? obj.buttonHidden : undefined;
  const buttonPosition: ChecklistButtonPosition | undefined =
    obj.buttonPosition === 'top-right' ||
    obj.buttonPosition === 'top-left' ||
    obj.buttonPosition === 'bottom-right' ||
    obj.buttonPosition === 'bottom-left'
      ? obj.buttonPosition
      : undefined;
  const useCase: CashflowChecklistUseCase | undefined =
    obj.useCase === 'import_history' || obj.useCase === 'manual_tracking'
      ? obj.useCase
      : undefined;

  if (
    checkedIds.length === 0 &&
    uncheckedAutoIds.length === 0 &&
    bannerDismissed === undefined &&
    buttonHidden === undefined &&
    buttonPosition === undefined &&
    useCase === undefined
  ) {
    return undefined;
  }

  return {
    checkedIds,
    ...(uncheckedAutoIds.length > 0 ? { uncheckedAutoIds } : {}),
    ...(bannerDismissed !== undefined ? { bannerDismissed } : {}),
    ...(buttonHidden !== undefined ? { buttonHidden } : {}),
    ...(buttonPosition !== undefined ? { buttonPosition } : {}),
    ...(useCase !== undefined ? { useCase } : {}),
  };
}

export function normalizeLedgerDocument(raw: unknown): LedgerDocument {
  const fallback = createEmptyLedger();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Partial<LedgerDocument>;
  const { normalizedTags, seenTagIds, tagIdByLowerName } = normalizeTagList(obj);
  const normalizedTransactions: Transaction[] = Array.isArray(obj.transactions)
    ? obj.transactions.map((rawTx) =>
        normalizeSingleTransaction(rawTx, normalizedTags, seenTagIds, tagIdByLowerName)
      )
    : [];

  return finalizeNormalizedLedger(obj, fallback, normalizedTags, normalizedTransactions);
}

export async function normalizeLedgerDocumentAsync(
  raw: unknown,
  onProgress?: TaskProgressCallback
): Promise<LedgerDocument> {
  const fallback = createEmptyLedger();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Partial<LedgerDocument>;
  const { normalizedTags, seenTagIds, tagIdByLowerName } = normalizeTagList(obj);
  const rawTxList = Array.isArray(obj.transactions) ? obj.transactions : [];
  const total = rawTxList.length;
  const normalizedTransactions: Transaction[] = new Array(total);

  onProgress?.({
    phase: total > 0 ? 'Normalizing transactions…' : 'Preparing ledger…',
    percent: 50,
    processed: total > 0 ? 0 : undefined,
    total: total > 0 ? total : undefined,
  });

  let sliceStart = performance.now();
  for (let i = 0; i < total; i += 1) {
    normalizedTransactions[i] = normalizeSingleTransaction(
      rawTxList[i],
      normalizedTags,
      seenTagIds,
      tagIdByLowerName
    );
    if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
      const processed = i + 1;
      const pct = Math.round(50 + (processed / total) * 40);
      onProgress?.({
        phase: 'Normalizing transactions…',
        percent: pct,
        processed,
        total,
      });
      await yieldToMain();
      sliceStart = performance.now();
    }
  }

  onProgress?.({
    phase: total > 0 ? 'Normalizing transactions…' : 'Preparing ledger…',
    percent: 90,
    processed: total > 0 ? total : undefined,
    total: total > 0 ? total : undefined,
  });

  return finalizeNormalizedLedger(obj, fallback, normalizedTags, normalizedTransactions);
}

export interface LoadedLocalFileResult {
  ledger: LedgerDocument;
  fileName: string;
  fileHandle: LocalFileHandle | null;
}

export function ensureCcfFileName(fileName?: string | null): string {
  const trimmed = fileName?.trim() ?? '';
  if (!trimmed) return DEFAULT_LEDGER_FILENAME;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith(LEDGER_FILE_EXTENSION)) {
    return trimmed;
  }
  if (lower.endsWith('.json')) {
    return `${trimmed.slice(0, -5)}${LEDGER_FILE_EXTENSION}`;
  }
  return `${trimmed}${LEDGER_FILE_EXTENSION}`;
}

export function serializeLedgerForFile(ledger: LedgerDocument): string {
  const payload: LedgerDocument = {
    ...ledger,
    updatedAt: new Date().toISOString(),
  };
  const pretty = JSON.stringify(payload, null, 2);
  if (pretty.length <= COMPACT_THRESHOLD_BYTES) {
    return pretty;
  }
  return JSON.stringify(payload);
}

export async function parseLedgerFromFile(
  file: File,
  onProgress?: TaskProgressCallback
): Promise<LedgerDocument> {
  const text = await readFileTextWithProgress(file, onProgress, 5, 35);
  onProgress?.({ phase: 'Parsing JSON…', percent: 40 });
  await yieldToMain();

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`"${file.name}" is not a valid JSON ${LEDGER_FILE_DESCRIPTION}.`);
  }

  onProgress?.({ phase: 'Validating ledger structure…', percent: 46 });
  await yieldToMain();

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`"${file.name}" does not contain a valid ${LEDGER_FILE_DESCRIPTION}.`);
  }

  const obj = raw as Record<string, unknown>;
  const hasLedgerFields =
    Array.isArray(obj.transactions) ||
    Array.isArray(obj.categories) ||
    Array.isArray(obj.rules);

  if (!hasLedgerFields) {
    throw new Error(
      `"${file.name}" does not appear to be a ClearCashflow ${LEDGER_FILE_DESCRIPTION}.`
    );
  }

  return normalizeLedgerDocumentAsync(raw, onProgress);
}

export async function openLedgerWithNativePicker(
  onProgress?: TaskProgressCallback
): Promise<LoadedLocalFileResult | null> {
  const loaded = await openJsonDocumentWithNativePicker({
    description: LEDGER_FILE_DESCRIPTION,
    extensionLabel: LEDGER_FILE_EXTENSION,
    parseFile: parseLedgerFromFile,
    onProgress,
  });
  if (!loaded) return null;
  return {
    ledger: loaded.data,
    fileName: loaded.fileName,
    fileHandle: loaded.fileHandle,
  };
}

export function triggerDownloadLedgerFile(
  content: string,
  fileName: string
): SavedLocalFileResult {
  const safeName = ensureCcfFileName(fileName);

  downloadBlobFile(content, safeName, 'application/json;charset=utf-8');

  return {
    fileName: safeName,
    fileHandle: null,
    method: 'download',
    savedAt: new Date().toISOString(),
  };
}

export async function saveLedgerToLocalFile(
  ledger: LedgerDocument,
  options: {
    fileHandle?: LocalFileHandle | null;
    suggestedName?: string;
    forceSaveAs?: boolean;
    forcePicker?: boolean;
    forceDownload?: boolean;
    onProgress?: TaskProgressCallback;
  } = {}
): Promise<SavedLocalFileResult | null> {
  return saveJsonDocumentToLocalFile({
    serialize: () => serializeLedgerForFile(ledger),
    ensureFileName: ensureCcfFileName,
    description: LEDGER_FILE_DESCRIPTION,
    extensionLabel: LEDGER_FILE_EXTENSION,
    serializePhaseLabel: 'Serializing ledger…',
    finalizePhaseLabel: 'Finalizing backup…',
    options: {
      ...options,
      checkWritePermission: true,
    },
  });
}
