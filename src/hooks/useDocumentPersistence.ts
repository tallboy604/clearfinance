import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  TaskProgressCallback,
  TaskProgressState,
} from "../components/TaskProgressOverlay";
import type {
  LocalFileHandle,
  SavedLocalFileResult,
} from "../services/localFile";
import { yieldToMain } from "../utils/importers";
import {
  MAX_UNSAVED_CHANGE_LOG,
  type UnsavedChangeEntry,
} from "../utils/saveChangeSummary";

const MAX_UNDO_HISTORY = 25;

const TEXT_INPUT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isTextEditingElement(active: HTMLElement | null): boolean {
  if (!active) return false;
  return TEXT_INPUT_TAGS.has(active.tagName) || active.isContentEditable;
}

function isUndoKeyboardShortcut(e: KeyboardEvent): boolean {
  return (
    (e.metaKey || e.ctrlKey) &&
    !e.shiftKey &&
    !e.altKey &&
    e.key.toLowerCase() === "z"
  );
}

function isFallbackPickerDomError(err: unknown): boolean {
  return (
    err instanceof DOMException &&
    (err.name === "SecurityError" || err.name === "NotAllowedError")
  );
}

export interface DocumentUndoEntry<TDoc> {
  snapshot: TDoc;
  label: string;
}

export interface StoredDocumentSnapshot<TDoc> {
  doc: TDoc;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasUnsavedFileChanges: boolean;
  unsavedChangesLog?: UnsavedChangeEntry[];
  browserSavedAt: string;
}

export interface LoadedDocumentResult<TDoc> {
  doc: TDoc;
  fileName: string;
  fileHandle: LocalFileHandle | null;
}

export interface DocumentPersistenceMessages<TDoc> {
  loadProgressTitle: string;
  saveProgressTitle: string;
  clearPhaseLabel: string;
  readBrowserError: string;
  saveBrowserError: string;
  clearBrowserError: string;
  clearToast: string;
  startFreshError: string;
  startFreshToast: string;
  loadFileError: string;
  readFileError: string;
  saveFileError: string;
  defaultEditLabel: string;
  formatLoadedToast: (result: LoadedDocumentResult<TDoc>) => string;
}

export interface UseDocumentPersistenceConfig<
  TDoc extends { updatedAt: string },
> {
  isActiveApp: boolean;
  defaultFileName: string;
  showToast: (message: string, canUndo?: boolean) => void;
  createEmptyDoc: () => TDoc;
  createFreshDoc?: (prevDoc: TDoc) => TDoc;
  prepareDocForSave?: (doc: TDoc) => TDoc;
  loadBrowserDoc: () => Promise<StoredDocumentSnapshot<TDoc> | null>;
  saveBrowserDoc: (payload: {
    doc: TDoc;
    localFileName: string | null;
    localFileSavedAt: string | null;
    hasUnsavedFileChanges: boolean;
    unsavedChangesLog: UnsavedChangeEntry[];
  }) => Promise<{ browserSavedAt: string }>;
  clearBrowserDoc: (
    mode: "clear" | "fresh" | "load",
    loadedDoc?: TDoc,
  ) => Promise<void>;
  canUseNativeOpenPicker: () => boolean;
  openWithNativePicker: (
    onProgress?: TaskProgressCallback,
  ) => Promise<LoadedDocumentResult<TDoc> | null>;
  parseFromFile: (
    file: File,
    onProgress?: TaskProgressCallback,
  ) => Promise<TDoc>;
  saveToLocalFile: (
    doc: TDoc,
    options: {
      fileHandle?: LocalFileHandle | null;
      suggestedName?: string;
      forceSaveAs?: boolean;
      forcePicker?: boolean;
      forceDownload?: boolean;
      onProgress?: TaskProgressCallback;
    },
  ) => Promise<SavedLocalFileResult | null>;
  canEnterOnUpdate?: boolean;
  routeHydrateErrorToWelcome?: boolean;
  onHydratedDoc?: (doc: TDoc) => void;
  onLoadedDoc?: (doc: TDoc) => void;
  onUndoDoc?: (doc: TDoc) => void;
  onAfterClear?: () => void;
  onAfterFresh?: () => void;
  onClearError?: () => void;
  messages: DocumentPersistenceMessages<TDoc>;
}

export function useDocumentPersistence<TDoc extends { updatedAt: string }>(
  config: UseDocumentPersistenceConfig<TDoc>,
) {
  const configRef = useRef(config);
  configRef.current = config;

  const [isHydratingStorage, setIsHydratingStorage] = useState(true);
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState(false);
  const [welcomeNotice, setWelcomeNotice] = useState<string | null>(null);
  const [doc, setDoc] = useState<TDoc>(() => config.createEmptyDoc());
  const [lastSavedDoc, setLastSavedDoc] = useState<TDoc | null>(null);
  const [unsavedChangesLog, setUnsavedChangesLog] = useState<
    UnsavedChangeEntry[]
  >([]);
  const [undoStack, setUndoStack] = useState<DocumentUndoEntry<TDoc>[]>([]);
  const [localFileHandle, setLocalFileHandle] =
    useState<LocalFileHandle | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileSavedAt, setLocalFileSavedAt] = useState<string | null>(null);
  const [hasUnsavedFileChanges, setHasUnsavedFileChanges] = useState(false);
  const [browserSavedAt, setBrowserSavedAt] = useState<string | null>(null);
  const [isFileBusy, setIsFileBusy] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isClearingStorage, setIsClearingStorage] = useState(false);
  const [fileProgress, setFileProgress] = useState<TaskProgressState | null>(
    null,
  );

  const docRef = useRef<TDoc>(doc);
  const savedLocalDocRef = useRef<TDoc | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingOnLoadedRef = useRef<(() => void) | undefined>(undefined);
  const undoStackRef = useRef<DocumentUndoEntry<TDoc>[]>(undoStack);
  const unsavedChangesLogRef = useRef<UnsavedChangeEntry[]>(unsavedChangesLog);
  const localFileNameRef = useRef<string | null>(localFileName);
  const localFileSavedAtRef = useRef<string | null>(localFileSavedAt);
  const hasUnsavedRef = useRef<boolean>(hasUnsavedFileChanges);
  const hasEnteredRef = useRef<boolean>(hasEnteredWorkspace);
  const autoSaveTimerRef = useRef<number | null>(null);
  const hasPendingAutoSaveRef = useRef(false);

  useEffect(() => {
    docRef.current = doc;
    undoStackRef.current = undoStack;
    unsavedChangesLogRef.current = unsavedChangesLog;
    localFileNameRef.current = localFileName;
    localFileSavedAtRef.current = localFileSavedAt;
    hasUnsavedRef.current = hasUnsavedFileChanges;
    hasEnteredRef.current = hasEnteredWorkspace;
  }, [
    doc,
    undoStack,
    unsavedChangesLog,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    hasEnteredWorkspace,
  ]);

  const clearPendingAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
  }, []);

  const persistNowToBrowser = useCallback(async () => {
    clearPendingAutoSave();
    const current = configRef.current;
    try {
      const saved = await current.saveBrowserDoc({
        doc: docRef.current,
        localFileName: localFileNameRef.current,
        localFileSavedAt: localFileSavedAtRef.current,
        hasUnsavedFileChanges: hasUnsavedRef.current,
        unsavedChangesLog: unsavedChangesLogRef.current,
      });
      setBrowserSavedAt(saved.browserSavedAt);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : current.messages.saveBrowserError,
      );
    }
  }, [clearPendingAutoSave]);

  const applyHydratedSnapshot = useCallback(
    (stored: StoredDocumentSnapshot<TDoc> | null) => {
      if (!stored) {
        hasEnteredRef.current = false;
        setHasEnteredWorkspace(false);
        return;
      }

      const baseline = stored.hasUnsavedFileChanges ? null : stored.doc;
      const hydratedLog = stored.hasUnsavedFileChanges
        ? (stored.unsavedChangesLog ?? [])
        : [];
      docRef.current = stored.doc;
      savedLocalDocRef.current = baseline;
      unsavedChangesLogRef.current = hydratedLog;
      localFileNameRef.current = stored.localFileName;
      localFileSavedAtRef.current = stored.localFileSavedAt;
      hasUnsavedRef.current = stored.hasUnsavedFileChanges;
      hasEnteredRef.current = true;

      setDoc(stored.doc);
      setLastSavedDoc(baseline);
      setUnsavedChangesLog(hydratedLog);
      setLocalFileName(stored.localFileName);
      setLocalFileSavedAt(stored.localFileSavedAt);
      setHasUnsavedFileChanges(stored.hasUnsavedFileChanges);
      setBrowserSavedAt(stored.browserSavedAt);
      configRef.current.onHydratedDoc?.(stored.doc);
      setHasEnteredWorkspace(true);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    configRef.current
      .loadBrowserDoc()
      .then((stored) => {
        if (!cancelled) applyHydratedSnapshot(stored);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : configRef.current.messages.readBrowserError;
        if (configRef.current.routeHydrateErrorToWelcome) {
          setWelcomeNotice(msg);
          setHasEnteredWorkspace(false);
        } else {
          setStorageError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setIsHydratingStorage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [applyHydratedSnapshot]);

  useEffect(() => {
    void doc;
    void localFileName;
    void localFileSavedAt;
    void hasUnsavedFileChanges;
    if (isHydratingStorage || !hasEnteredWorkspace) return;
    hasPendingAutoSaveRef.current = true;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void persistNowToBrowser();
    }, 120);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [
    doc,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    isHydratingStorage,
    hasEnteredWorkspace,
    persistNowToBrowser,
  ]);

  useEffect(() => {
    const flushIfPending = () => {
      if (hasEnteredRef.current && hasPendingAutoSaveRef.current) {
        void persistNowToBrowser();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushIfPending();
      }
    };
    window.addEventListener("pagehide", flushIfPending);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushIfPending);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [persistNowToBrowser]);

  const updateDoc = useCallback(
    (updater: (prev: TDoc) => TDoc, label?: string) => {
      const prev = docRef.current;
      const nextBody = updater(prev);
      if (nextBody === prev) return;
      const resolvedLabel =
        label ?? configRef.current.messages.defaultEditLabel;
      const next: TDoc = {
        ...nextBody,
        updatedAt: new Date().toISOString(),
      };
      const nextStack = [
        ...undoStackRef.current.slice(-(MAX_UNDO_HISTORY - 1)),
        { snapshot: prev, label: resolvedLabel },
      ];
      const nextLog = [
        ...unsavedChangesLogRef.current.slice(-(MAX_UNSAVED_CHANGE_LOG - 1)),
        { label: resolvedLabel, timestamp: new Date().toISOString() },
      ];
      docRef.current = next;
      undoStackRef.current = nextStack;
      unsavedChangesLogRef.current = nextLog;
      hasUnsavedRef.current = true;
      setDoc(next);
      setUndoStack(nextStack);
      setUnsavedChangesLog(nextLog);
      setHasUnsavedFileChanges(true);
      if (configRef.current.canEnterOnUpdate) {
        hasEnteredRef.current = true;
        setHasEnteredWorkspace(true);
      }
    },
    [],
  );

  const enterWorkspace = useCallback(
    (initialDoc?: TDoc) => {
      if (initialDoc) {
        docRef.current = initialDoc;
        setDoc(initialDoc);
      }
      setWelcomeNotice(null);
      hasEnteredRef.current = true;
      setHasEnteredWorkspace(true);
      void persistNowToBrowser();
    },
    [persistNowToBrowser],
  );

  const clearBrowserStorage = useCallback(async (): Promise<boolean> => {
    clearPendingAutoSave();
    const current = configRef.current;
    setIsClearingStorage(true);
    setFileProgress({
      title: "Clearing Browser Storage",
      phase: current.messages.clearPhaseLabel,
      percent: 45,
    });
    try {
      await yieldToMain();
      await current.clearBrowserDoc("clear");
      setFileProgress({
        title: "Clearing Browser Storage",
        phase: "Resetting workspace…",
        percent: 90,
      });
      await yieldToMain();
      const empty = current.createEmptyDoc();
      docRef.current = empty;
      savedLocalDocRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedRef.current = false;
      hasEnteredRef.current = false;

      setDoc(empty);
      setLastSavedDoc(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setBrowserSavedAt(null);
      setStorageError(null);
      setWelcomeNotice(null);
      setHasEnteredWorkspace(false);
      current.onAfterClear?.();
      current.showToast(current.messages.clearToast);
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : current.messages.clearBrowserError,
      );
      return false;
    } finally {
      setIsClearingStorage(false);
      setFileProgress(null);
    }
  }, [clearPendingAutoSave]);

  const startOverFromScratch = useCallback(async (): Promise<boolean> => {
    clearPendingAutoSave();
    const current = configRef.current;
    setIsClearingStorage(true);
    try {
      await current.clearBrowserDoc("fresh");
      const fresh = current.createFreshDoc
        ? current.createFreshDoc(docRef.current)
        : current.createEmptyDoc();
      docRef.current = fresh;
      savedLocalDocRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedRef.current = false;
      hasEnteredRef.current = true;

      setDoc(fresh);
      setLastSavedDoc(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setStorageError(null);
      setHasEnteredWorkspace(true);
      current.onAfterFresh?.();
      await persistNowToBrowser();
      current.showToast(current.messages.startFreshToast);
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : current.messages.startFreshError,
      );
      return false;
    } finally {
      setIsClearingStorage(false);
    }
  }, [clearPendingAutoSave, persistNowToBrowser]);

  const applyLoadedLocalFile = useCallback(
    async (result: LoadedDocumentResult<TDoc>, onLoaded?: () => void) => {
      clearPendingAutoSave();
      const current = configRef.current;

      setFileProgress({
        title: current.messages.loadProgressTitle,
        phase: "Clearing browser storage…",
        percent: 92,
      });
      await yieldToMain();
      await current.clearBrowserDoc("load", result.doc);

      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      setUndoStack([]);
      setUnsavedChangesLog([]);

      docRef.current = result.doc;
      savedLocalDocRef.current = result.doc;
      localFileNameRef.current = result.fileName;
      localFileSavedAtRef.current = null;
      hasUnsavedRef.current = false;
      hasEnteredRef.current = true;

      setDoc(result.doc);
      setLastSavedDoc(result.doc);
      setLocalFileHandle(result.fileHandle);
      setLocalFileName(result.fileName);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      current.onLoadedDoc?.(result.doc);

      setWelcomeNotice(null);
      setStorageError(null);
      setHasEnteredWorkspace(true);
      onLoaded?.();
      setFileProgress({
        title: current.messages.loadProgressTitle,
        phase: "Saving to browser storage…",
        percent: 97,
      });
      await yieldToMain();
      await persistNowToBrowser();

      current.showToast(current.messages.formatLoadedToast(result), false);
    },
    [clearPendingAutoSave, persistNowToBrowser],
  );

  const reportFileError = useCallback((err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : fallback;
    if (
      !hasEnteredRef.current &&
      configRef.current.routeHydrateErrorToWelcome
    ) {
      setWelcomeNotice(msg);
    } else {
      setStorageError(msg);
    }
    configRef.current.showToast(msg);
  }, []);

  const triggerFallbackFileInput = useCallback(() => {
    const input = localFileInputRef.current;
    if (!input) return;
    input.value = "";
    input.click();
  }, []);

  const openWithNativePickerFlow = useCallback(async () => {
    const current = configRef.current;
    setIsFileBusy(true);
    setWelcomeNotice(null);
    setStorageError(null);
    try {
      const result = await current.openWithNativePicker((update) =>
        setFileProgress({
          title: current.messages.loadProgressTitle,
          ...update,
        }),
      );
      const cb = pendingOnLoadedRef.current;
      pendingOnLoadedRef.current = undefined;
      if (result) {
        await applyLoadedLocalFile(result, cb);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        pendingOnLoadedRef.current = undefined;
        return;
      }
      if (isFallbackPickerDomError(err)) {
        triggerFallbackFileInput();
        return;
      }
      pendingOnLoadedRef.current = undefined;
      reportFileError(err, current.messages.loadFileError);
    } finally {
      setIsFileBusy(false);
      setFileProgress(null);
    }
  }, [applyLoadedLocalFile, reportFileError, triggerFallbackFileInput]);

  const requestLoadFromFile = useCallback(
    async (onLoaded?: () => void) => {
      pendingOnLoadedRef.current = onLoaded;
      if (configRef.current.canUseNativeOpenPicker()) {
        await openWithNativePickerFlow();
        return;
      }
      triggerFallbackFileInput();
    },
    [openWithNativePickerFlow, triggerFallbackFileInput],
  );

  const handleLocalFileInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>, onLoaded?: () => void) => {
      const inputEl = e.currentTarget;
      const file = inputEl.files?.[0];
      if (!file) {
        inputEl.value = "";
        pendingOnLoadedRef.current = undefined;
        return;
      }

      const resolvedOnLoaded = onLoaded ?? pendingOnLoadedRef.current;
      pendingOnLoadedRef.current = undefined;
      const current = configRef.current;

      setIsFileBusy(true);
      setWelcomeNotice(null);
      setStorageError(null);
      setFileProgress({
        title: current.messages.loadProgressTitle,
        phase: `Opening ${file.name}…`,
        percent: 3,
      });
      try {
        const parsed = await current.parseFromFile(file, (update) =>
          setFileProgress({
            title: current.messages.loadProgressTitle,
            ...update,
          }),
        );
        await applyLoadedLocalFile(
          {
            doc: parsed,
            fileName: file.name,
            fileHandle: null,
          },
          resolvedOnLoaded,
        );
      } catch (err) {
        reportFileError(err, current.messages.readFileError);
      } finally {
        inputEl.value = "";
        setIsFileBusy(false);
        setFileProgress(null);
      }
    },
    [applyLoadedLocalFile, reportFileError],
  );

  const commitSavedResult = useCallback(
    (snapshotToSave: TDoc, result: SavedLocalFileResult) => {
      localFileNameRef.current = result.fileName;
      localFileSavedAtRef.current = result.savedAt;
      hasUnsavedRef.current = false;
      savedLocalDocRef.current = snapshotToSave;
      unsavedChangesLogRef.current = [];

      setLastSavedDoc(snapshotToSave);
      setUnsavedChangesLog([]);
      setLocalFileHandle(result.fileHandle);
      setLocalFileName(result.fileName);
      setLocalFileSavedAt(result.savedAt);
      setHasUnsavedFileChanges(false);
      void persistNowToBrowser();

      const msg =
        result.method === "handle"
          ? `Saved changes to ${result.fileName}`
          : `Saved ${result.fileName}`;
      configRef.current.showToast(msg);
    },
    [persistNowToBrowser],
  );

  const handleSaveToLocalFile = useCallback(
    async (
      customFileName?: string,
      forceSaveAs = false,
      mode: "picker" | "download" | "auto" = "auto",
    ) => {
      const current = configRef.current;
      setIsFileBusy(true);
      setStorageError(null);
      try {
        const snapshotToSave = current.prepareDocForSave
          ? current.prepareDocForSave(docRef.current)
          : docRef.current;
        const suggested =
          customFileName || localFileName || current.defaultFileName;
        const handleForSave =
          mode === "picker" && forceSaveAs ? null : localFileHandle;
        const result = await current.saveToLocalFile(snapshotToSave, {
          fileHandle: handleForSave,
          suggestedName: suggested,
          forceSaveAs,
          forcePicker: mode === "picker",
          forceDownload: mode === "download",
          onProgress: (update) =>
            setFileProgress({
              title: current.messages.saveProgressTitle,
              ...update,
            }),
        });
        if (!result) return;

        commitSavedResult(snapshotToSave, result);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : current.messages.saveFileError;
        setStorageError(msg);
        current.showToast(msg);
      } finally {
        setIsFileBusy(false);
        setFileProgress(null);
      }
    },
    [commitSavedResult, localFileHandle, localFileName],
  );

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    undoStackRef.current = nextStack;
    docRef.current = entry.snapshot;
    const unsaved = entry.snapshot !== savedLocalDocRef.current;
    const nextLog = unsaved ? unsavedChangesLogRef.current.slice(0, -1) : [];
    unsavedChangesLogRef.current = nextLog;
    hasUnsavedRef.current = unsaved;
    setUndoStack(nextStack);
    setUnsavedChangesLog(nextLog);
    setDoc(entry.snapshot);
    setHasUnsavedFileChanges(unsaved);
    configRef.current.onUndoDoc?.(entry.snapshot);
    configRef.current.showToast(`Undid: ${entry.label}`);
  }, []);

  // Global Ctrl+Z / Cmd+Z shortcut (ignored inside text inputs/selects)
  useEffect(() => {
    if (!config.isActiveApp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isUndoKeyboardShortcut(e)) return;
      if (isTextEditingElement(document.activeElement as HTMLElement | null)) {
        return;
      }
      const canUndoNow =
        hasEnteredRef.current &&
        !isHydratingStorage &&
        undoStackRef.current.length > 0;
      if (!canUndoNow) return;

      e.preventDefault();
      handleUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [config.isActiveApp, isHydratingStorage, handleUndo]);

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  return {
    isHydratingStorage,
    hasEnteredWorkspace,
    welcomeNotice,
    doc,
    lastSavedDoc,
    unsavedChangesLog,
    undoStack,
    localFileInputRef,
    localFileHandle,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    browserSavedAt,
    isFileBusy,
    storageError,
    clearStorageError,
    isClearingStorage,
    fileProgress,
    enterWorkspace,
    clearBrowserStorage,
    startOverFromScratch,
    requestLoadFromFile,
    handleLocalFileInputChange,
    handleSaveToLocalFile,
    updateDoc,
    handleUndo,
  };
}
