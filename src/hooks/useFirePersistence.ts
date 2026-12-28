import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  canUseNativeOpenPicker,
  clearFireBrowserDoc,
  DEFAULT_FIRE_FILENAME,
  LoadedFireLocalFileResult,
  loadFireBrowserDoc,
  openFireDocWithNativePicker,
  parseFireDocFromFile,
  saveFireBrowserDoc,
  saveFireDocToLocalFile,
} from '../services/fireStorage';
import { LocalFileHandle } from '../services/localFile';
import { FireDocument } from '../types/fire';
import { createEmptyFireDocument } from '../utils/fireDefaults';
import { yieldToMain } from '../utils/importers';
import {
  MAX_UNSAVED_CHANGE_LOG,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import type { TaskProgressState } from '../components/TaskProgressOverlay';

const MAX_UNDO_HISTORY = 25;

export interface FireUndoEntry {
  snapshot: FireDocument;
  label: string;
}

interface UseFirePersistenceOptions {
  isActiveApp: boolean;
  showToast: (message: string, canUndo?: boolean) => void;
  defaultCurrency?: string;
}

export function useFirePersistence({
  isActiveApp,
  showToast,
  defaultCurrency = 'CAD',
}: UseFirePersistenceOptions) {
  const [isHydratingFire, setIsHydratingFire] = useState(true);
  const [hasEnteredFire, setHasEnteredFire] = useState(false);
  const [fireDoc, setFireDoc] = useState<FireDocument>(() =>
    createEmptyFireDocument(defaultCurrency)
  );
  const [lastSavedFireDoc, setLastSavedFireDoc] = useState<FireDocument | null>(null);
  const [unsavedChangesLog, setUnsavedChangesLog] = useState<UnsavedChangeEntry[]>([]);
  const [undoStack, setUndoStack] = useState<FireUndoEntry[]>([]);
  const [localFileHandle, setLocalFileHandle] = useState<LocalFileHandle | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileSavedAt, setLocalFileSavedAt] = useState<string | null>(null);
  const [hasUnsavedFileChanges, setHasUnsavedFileChanges] = useState(false);
  const [browserSavedAt, setBrowserSavedAt] = useState<string | null>(null);
  const [isFileBusy, setIsFileBusy] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isClearingStorage, setIsClearingStorage] = useState(false);
  const [fileProgress, setFileProgress] = useState<TaskProgressState | null>(null);

  const docRef = useRef<FireDocument>(fireDoc);
  const savedLocalDocRef = useRef<FireDocument | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingOnLoadedRef = useRef<(() => void) | undefined>(undefined);
  const undoStackRef = useRef<FireUndoEntry[]>(undoStack);
  const unsavedChangesLogRef = useRef<UnsavedChangeEntry[]>(unsavedChangesLog);
  const localFileNameRef = useRef<string | null>(localFileName);
  const localFileSavedAtRef = useRef<string | null>(localFileSavedAt);
  const hasUnsavedRef = useRef<boolean>(hasUnsavedFileChanges);
  const hasEnteredRef = useRef<boolean>(hasEnteredFire);
  const autoSaveTimerRef = useRef<number | null>(null);
  const hasPendingAutoSaveRef = useRef(false);

  useEffect(() => {
    docRef.current = fireDoc;
    undoStackRef.current = undoStack;
    unsavedChangesLogRef.current = unsavedChangesLog;
    localFileNameRef.current = localFileName;
    localFileSavedAtRef.current = localFileSavedAt;
    hasUnsavedRef.current = hasUnsavedFileChanges;
    hasEnteredRef.current = hasEnteredFire;
  }, [
    fireDoc,
    undoStack,
    unsavedChangesLog,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    hasEnteredFire,
  ]);

  useEffect(() => {
    let cancelled = false;
    loadFireBrowserDoc()
      .then((stored) => {
        if (cancelled) return;
        if (stored) {
          const baseline = stored.hasUnsavedFileChanges ? null : stored.doc;
          const hydratedLog = stored.hasUnsavedFileChanges
            ? stored.unsavedChangesLog ?? []
            : [];
          docRef.current = stored.doc;
          savedLocalDocRef.current = baseline;
          unsavedChangesLogRef.current = hydratedLog;
          localFileNameRef.current = stored.localFileName;
          localFileSavedAtRef.current = stored.localFileSavedAt;
          hasUnsavedRef.current = stored.hasUnsavedFileChanges;
          hasEnteredRef.current = true;

          setFireDoc(stored.doc);
          setLastSavedFireDoc(baseline);
          setUnsavedChangesLog(hydratedLog);
          setLocalFileName(stored.localFileName);
          setLocalFileSavedAt(stored.localFileSavedAt);
          setHasUnsavedFileChanges(stored.hasUnsavedFileChanges);
          setBrowserSavedAt(stored.browserSavedAt);
          setHasEnteredFire(true);
        } else {
          setHasEnteredFire(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStorageError(
          err instanceof Error ? err.message : 'Unable to read saved ClearFIRE browser storage.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsHydratingFire(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const persistNowToBrowser = useCallback(async () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
    try {
      const saved = await saveFireBrowserDoc({
        doc: docRef.current,
        localFileName: localFileNameRef.current,
        localFileSavedAt: localFileSavedAtRef.current,
        hasUnsavedFileChanges: hasUnsavedRef.current,
        unsavedChangesLog: unsavedChangesLogRef.current,
      });
      setBrowserSavedAt(saved.browserSavedAt);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to save ClearFIRE plan to browser storage.'
      );
    }
  }, []);

  useEffect(() => {
    if (isHydratingFire || !hasEnteredFire) return;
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
    fireDoc,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    isHydratingFire,
    hasEnteredFire,
    persistNowToBrowser,
  ]);

  useEffect(() => {
    const flushIfPending = () => {
      if (hasEnteredRef.current && hasPendingAutoSaveRef.current) {
        void persistNowToBrowser();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushIfPending();
    };
    window.addEventListener('pagehide', flushIfPending);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushIfPending);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistNowToBrowser]);

  const updateFireDoc = useCallback(
    (updater: (prev: FireDocument) => FireDocument, label = 'Edit FIRE plan') => {
      const prev = docRef.current;
      const nextBody = updater(prev);
      if (nextBody === prev) return;
      const next: FireDocument = {
        ...nextBody,
        updatedAt: new Date().toISOString(),
      };
      const nextStack = [
        ...undoStackRef.current.slice(-(MAX_UNDO_HISTORY - 1)),
        { snapshot: prev, label },
      ];
      const nextLog = [
        ...unsavedChangesLogRef.current.slice(-(MAX_UNSAVED_CHANGE_LOG - 1)),
        { label, timestamp: new Date().toISOString() },
      ];
      docRef.current = next;
      undoStackRef.current = nextStack;
      unsavedChangesLogRef.current = nextLog;
      hasUnsavedRef.current = true;
      hasEnteredRef.current = true;
      setFireDoc(next);
      setUndoStack(nextStack);
      setUnsavedChangesLog(nextLog);
      setHasUnsavedFileChanges(true);
      setHasEnteredFire(true);
    },
    []
  );

  const enterFireWorkspace = useCallback(
    (initialDoc?: FireDocument) => {
      if (initialDoc) {
        docRef.current = initialDoc;
        setFireDoc(initialDoc);
      }
      hasEnteredRef.current = true;
      setHasEnteredFire(true);
      void persistNowToBrowser();
    },
    [persistNowToBrowser]
  );

  const clearFireStorage = useCallback(async (): Promise<boolean> => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
    setIsClearingStorage(true);
    setFileProgress({
      title: 'Clearing Browser Storage',
      phase: 'Removing saved ClearFIRE data…',
      percent: 45,
    });
    try {
      await yieldToMain();
      await clearFireBrowserDoc();
      setFileProgress({
        title: 'Clearing Browser Storage',
        phase: 'Resetting workspace…',
        percent: 90,
      });
      await yieldToMain();
      const empty = createEmptyFireDocument(defaultCurrency);
      docRef.current = empty;
      savedLocalDocRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedRef.current = false;
      hasEnteredRef.current = false;

      setFireDoc(empty);
      setLastSavedFireDoc(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setBrowserSavedAt(null);
      setStorageError(null);
      setHasEnteredFire(false);
      showToast('ClearFIRE browser storage cleared');
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to clear ClearFIRE browser storage.'
      );
      return false;
    } finally {
      setIsClearingStorage(false);
      setFileProgress(null);
    }
  }, [defaultCurrency, showToast]);

  const startOverFromScratch = useCallback(async (): Promise<boolean> => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
    setIsClearingStorage(true);
    try {
      await clearFireBrowserDoc();
      const prevDark = docRef.current.darkMode;
      const fresh: FireDocument = {
        ...createEmptyFireDocument(defaultCurrency),
        ...(typeof prevDark === 'boolean' ? { darkMode: prevDark } : {}),
      };
      docRef.current = fresh;
      savedLocalDocRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedRef.current = false;
      hasEnteredRef.current = true;

      setFireDoc(fresh);
      setLastSavedFireDoc(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setStorageError(null);
      setHasEnteredFire(true);
      await persistNowToBrowser();
      showToast('Started a fresh blank FIRE plan');
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to start over from scratch.'
      );
      return false;
    } finally {
      setIsClearingStorage(false);
    }
  }, [defaultCurrency, persistNowToBrowser, showToast]);

  const applyLoadedLocalFile = useCallback(
    async (result: LoadedFireLocalFileResult, onLoaded?: () => void) => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      hasPendingAutoSaveRef.current = false;

      // Clear existing browser storage state first before applying the newly loaded document
      setFileProgress({
        title: 'Loading ClearFIRE Plan',
        phase: 'Clearing browser storage…',
        percent: 92,
      });
      await yieldToMain();
      await clearFireBrowserDoc();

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

      setFireDoc(result.doc);
      setLastSavedFireDoc(result.doc);
      setLocalFileHandle(result.fileHandle);
      setLocalFileName(result.fileName);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setStorageError(null);
      setHasEnteredFire(true);
      onLoaded?.();
      setFileProgress({
        title: 'Loading ClearFIRE Plan',
        phase: 'Saving to browser storage…',
        percent: 97,
      });
      await yieldToMain();
      await persistNowToBrowser();

      showToast(
        `Loaded ${result.fileName} (${result.doc.portfolio.assets.length} portfolio asset${
          result.doc.portfolio.assets.length === 1 ? '' : 's'
        })`,
        false
      );
    },
    [persistNowToBrowser, showToast]
  );

  const triggerFallbackFileInput = useCallback(() => {
    const input = localFileInputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  }, []);

  const requestLoadFromFile = useCallback(
    async (onLoaded?: () => void) => {
      pendingOnLoadedRef.current = onLoaded;
      if (canUseNativeOpenPicker()) {
        setIsFileBusy(true);
        setStorageError(null);
        try {
          const result = await openFireDocWithNativePicker((update) =>
            setFileProgress({ title: 'Loading ClearFIRE Plan', ...update })
          );
          if (result) {
            const cb = pendingOnLoadedRef.current;
            pendingOnLoadedRef.current = undefined;
            await applyLoadedLocalFile(result, cb);
          } else {
            pendingOnLoadedRef.current = undefined;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            pendingOnLoadedRef.current = undefined;
            return;
          }
          if (
            err instanceof DOMException &&
            (err.name === 'SecurityError' || err.name === 'NotAllowedError')
          ) {
            triggerFallbackFileInput();
            return;
          }
          pendingOnLoadedRef.current = undefined;
          const msg = err instanceof Error ? err.message : 'Unable to load the selected file.';
          setStorageError(msg);
          showToast(msg);
        } finally {
          setIsFileBusy(false);
          setFileProgress(null);
        }
        return;
      }
      triggerFallbackFileInput();
    },
    [applyLoadedLocalFile, showToast, triggerFallbackFileInput]
  );

  const handleLocalFileInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>, onLoaded?: () => void) => {
      const inputEl = e.currentTarget;
      const file = inputEl.files?.[0];
      if (!file) {
        inputEl.value = '';
        pendingOnLoadedRef.current = undefined;
        return;
      }
      const resolvedOnLoaded = onLoaded ?? pendingOnLoadedRef.current;
      pendingOnLoadedRef.current = undefined;
      setIsFileBusy(true);
      setStorageError(null);
      setFileProgress({
        title: 'Loading ClearFIRE Plan',
        phase: `Opening ${file.name}…`,
        percent: 3,
      });
      try {
        const parsed = await parseFireDocFromFile(file, (update) =>
          setFileProgress({ title: 'Loading ClearFIRE Plan', ...update })
        );
        await applyLoadedLocalFile(
          { doc: parsed, fileName: file.name, fileHandle: null },
          resolvedOnLoaded
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to read the selected file.';
        setStorageError(msg);
        showToast(msg);
      } finally {
        inputEl.value = '';
        setIsFileBusy(false);
        setFileProgress(null);
      }
    },
    [applyLoadedLocalFile, showToast]
  );

  const handleSaveToLocalFile = useCallback(
    async (
      customFileName?: string,
      forceSaveAs = false,
      mode: 'picker' | 'download' | 'auto' = 'auto'
    ) => {
      setIsFileBusy(true);
      setStorageError(null);
      try {
        const suggested = customFileName || localFileName || DEFAULT_FIRE_FILENAME;
        const result = await saveFireDocToLocalFile(docRef.current, {
          fileHandle: mode === 'picker' && forceSaveAs ? null : localFileHandle,
          suggestedName: suggested,
          forceSaveAs,
          forcePicker: mode === 'picker',
          forceDownload: mode === 'download',
          onProgress: (update) =>
            setFileProgress({ title: 'Saving ClearFIRE Plan', ...update }),
        });
        if (!result) return;

        localFileNameRef.current = result.fileName;
        localFileSavedAtRef.current = result.savedAt;
        hasUnsavedRef.current = false;
        savedLocalDocRef.current = docRef.current;
        unsavedChangesLogRef.current = [];

        setLastSavedFireDoc(docRef.current);
        setUnsavedChangesLog([]);
        setLocalFileHandle(result.fileHandle);
        setLocalFileName(result.fileName);
        setLocalFileSavedAt(result.savedAt);
        setHasUnsavedFileChanges(false);
        void persistNowToBrowser();

        showToast(
          result.method === 'handle'
            ? `Saved changes to ${result.fileName}`
            : `Saved ${result.fileName}`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to save ClearFIRE file.';
        setStorageError(msg);
        showToast(msg);
      } finally {
        setIsFileBusy(false);
        setFileProgress(null);
      }
    },
    [localFileHandle, localFileName, persistNowToBrowser, showToast]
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
    setFireDoc(entry.snapshot);
    setHasUnsavedFileChanges(unsaved);
    showToast(`Undid: ${entry.label}`);
  }, [showToast]);

  useEffect(() => {
    if (!isActiveApp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'z') return;
      const active = document.activeElement as HTMLElement | null;
      if (active) {
        const tag = active.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable) {
          return;
        }
      }
      if (!hasEnteredRef.current || isHydratingFire || undoStackRef.current.length === 0) return;
      e.preventDefault();
      handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActiveApp, isHydratingFire, handleUndo]);

  return {
    isHydratingFire,
    hasEnteredFire,
    fireDoc,
    lastSavedFireDoc,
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
    clearStorageError: () => setStorageError(null),
    isClearingStorage,
    fileProgress,
    enterFireWorkspace,
    clearFireStorage,
    startOverFromScratch,
    requestLoadFromFile,
    handleLocalFileInputChange,
    handleSaveToLocalFile,
    updateFireDoc,
    handleUndo,
  };
}
