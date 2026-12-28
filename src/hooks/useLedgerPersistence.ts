import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearBrowserLedger,
  loadBrowserLedger,
  loadStoredTheme,
  saveBrowserLedger,
  saveStoredTheme,
} from '../services/browserStorage';
import {
  canUseNativeOpenPicker,
  DEFAULT_LEDGER_FILENAME,
  LoadedLocalFileResult,
  LocalFileHandle,
  openLedgerWithNativePicker,
  parseLedgerFromFile,
  saveLedgerToLocalFile,
} from '../services/localFile';
import { LedgerDocument } from '../types/finance';
import { createEmptyLedger } from '../utils/defaults';
import { yieldToMain } from '../utils/importers';
import {
  MAX_UNSAVED_CHANGE_LOG,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import type { TaskProgressState } from '../components/TaskProgressOverlay';

const MAX_UNDO_HISTORY = 25;

export interface UndoEntry {
  snapshot: LedgerDocument;
  label: string;
}

interface UseLedgerPersistenceOptions {
  isActiveApp?: boolean;
  showToast: (message: string, canUndo?: boolean) => void;
  onAfterClearStorage?: () => void;
}

export function useLedgerPersistence({
  isActiveApp = true,
  showToast,
  onAfterClearStorage,
}: UseLedgerPersistenceOptions) {
  const [isHydratingStorage, setIsHydratingStorage] = useState(true);
  const [showWelcome, setShowWelcome] = useState(true);
  const [welcomeNotice, setWelcomeNotice] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => loadStoredTheme());

  const [ledger, setLedger] = useState<LedgerDocument>(() => createEmptyLedger('CAD'));
  const [lastSavedLedger, setLastSavedLedger] = useState<LedgerDocument | null>(null);
  const [unsavedChangesLog, setUnsavedChangesLog] = useState<UnsavedChangeEntry[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [localFileHandle, setLocalFileHandle] = useState<LocalFileHandle | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileSavedAt, setLocalFileSavedAt] = useState<string | null>(null);
  const [hasUnsavedFileChanges, setHasUnsavedFileChanges] = useState(false);
  const [browserSavedAt, setBrowserSavedAt] = useState<string | null>(null);
  const [isFileBusy, setIsFileBusy] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isClearingStorage, setIsClearingStorage] = useState(false);
  const [fileProgress, setFileProgress] = useState<TaskProgressState | null>(null);

  const ledgerRef = useRef<LedgerDocument>(ledger);
  const savedLocalLedgerRef = useRef<LedgerDocument | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingOnLoadedRef = useRef<(() => void) | undefined>(undefined);
  const undoStackRef = useRef<UndoEntry[]>(undoStack);
  const unsavedChangesLogRef = useRef<UnsavedChangeEntry[]>(unsavedChangesLog);
  const localFileNameRef = useRef<string | null>(localFileName);
  const localFileSavedAtRef = useRef<string | null>(localFileSavedAt);
  const hasUnsavedFileChangesRef = useRef<boolean>(hasUnsavedFileChanges);
  const showWelcomeRef = useRef<boolean>(showWelcome);
  const autoSaveTimerRef = useRef<number | null>(null);
  const hasPendingAutoSaveRef = useRef(false);
  const isDarkRef = useRef<boolean>(isDark);

  useEffect(() => {
    ledgerRef.current = ledger;
    undoStackRef.current = undoStack;
    unsavedChangesLogRef.current = unsavedChangesLog;
    localFileNameRef.current = localFileName;
    localFileSavedAtRef.current = localFileSavedAt;
    hasUnsavedFileChangesRef.current = hasUnsavedFileChanges;
    showWelcomeRef.current = showWelcome;
  }, [
    ledger,
    undoStack,
    unsavedChangesLog,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    showWelcome,
  ]);

  useEffect(() => {
    isDarkRef.current = isDark;
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const updateLedger = useCallback(
    (updater: (prev: LedgerDocument) => LedgerDocument, label = 'Edit ledger') => {
      const prev = ledgerRef.current;
      const nextBody = updater(prev);
      if (nextBody === prev) return;
      const next: LedgerDocument = {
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
      ledgerRef.current = next;
      undoStackRef.current = nextStack;
      unsavedChangesLogRef.current = nextLog;
      hasUnsavedFileChangesRef.current = true;
      setLedger(next);
      setUndoStack(nextStack);
      setUnsavedChangesLog(nextLog);
      setHasUnsavedFileChanges(true);
    },
    []
  );

  const handleSetDarkMode = useCallback(
    (next: boolean) => {
      if (isDarkRef.current === next && ledgerRef.current.darkMode === next) return;
      isDarkRef.current = next;
      setIsDark(next);
      saveStoredTheme(next);
      updateLedger(
        (prev) => (prev.darkMode === next ? prev : { ...prev, darkMode: next }),
        next ? 'Switch to dark mode' : 'Switch to light mode'
      );
    },
    [updateLedger]
  );

  const handleToggleDark = useCallback(() => {
    handleSetDarkMode(!isDarkRef.current);
  }, [handleSetDarkMode]);

  // Hydrate ledger from browser storage on startup so refresh/restart resumes seamlessly
  useEffect(() => {
    let cancelled = false;
    loadBrowserLedger()
      .then((stored) => {
        if (cancelled) return;
        if (stored) {
          const baseline = stored.hasUnsavedFileChanges ? null : stored.ledger;
          const hydratedLog = stored.hasUnsavedFileChanges
            ? stored.unsavedChangesLog ?? []
            : [];
          ledgerRef.current = stored.ledger;
          savedLocalLedgerRef.current = baseline;
          unsavedChangesLogRef.current = hydratedLog;
          localFileNameRef.current = stored.localFileName;
          localFileSavedAtRef.current = stored.localFileSavedAt;
          hasUnsavedFileChangesRef.current = stored.hasUnsavedFileChanges;
          showWelcomeRef.current = false;

          setLedger(stored.ledger);
          setLastSavedLedger(baseline);
          setUnsavedChangesLog(hydratedLog);
          setLocalFileName(stored.localFileName);
          setLocalFileSavedAt(stored.localFileSavedAt);
          setHasUnsavedFileChanges(stored.hasUnsavedFileChanges);
          setBrowserSavedAt(stored.browserSavedAt);
          if (typeof stored.ledger.darkMode === 'boolean') {
            isDarkRef.current = stored.ledger.darkMode;
            setIsDark(stored.ledger.darkMode);
            saveStoredTheme(stored.ledger.darkMode);
          }
          setShowWelcome(false);
        } else {
          setShowWelcome(true);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setWelcomeNotice(
          err instanceof Error ? err.message : 'Unable to read saved browser storage.'
        );
        setShowWelcome(true);
      })
      .finally(() => {
        if (!cancelled) {
          setIsHydratingStorage(false);
        }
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
      const saved = await saveBrowserLedger({
        ledger: ledgerRef.current,
        localFileName: localFileNameRef.current,
        localFileSavedAt: localFileSavedAtRef.current,
        hasUnsavedFileChanges: hasUnsavedFileChangesRef.current,
        unsavedChangesLog: unsavedChangesLogRef.current,
      });
      setBrowserSavedAt(saved.browserSavedAt);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to save ledger to browser storage.'
      );
    }
  }, []);

  // Automatically save changes to browser storage after short debounce
  useEffect(() => {
    if (isHydratingStorage || showWelcome) return;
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
    ledger,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    isHydratingStorage,
    showWelcome,
    persistNowToBrowser,
  ]);

  // Flush pending browser storage writes if tab is hidden or page is refreshed/closed
  useEffect(() => {
    const flushIfPending = () => {
      if (!showWelcomeRef.current && hasPendingAutoSaveRef.current) {
        void persistNowToBrowser();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushIfPending();
      }
    };
    window.addEventListener('pagehide', flushIfPending);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushIfPending);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistNowToBrowser]);

  const handleGetStarted = useCallback(() => {
    setWelcomeNotice(null);
    setShowWelcome(false);
    showWelcomeRef.current = false;
    void persistNowToBrowser();
  }, [persistNowToBrowser]);

  const clearBrowserStorage = useCallback(async (): Promise<boolean> => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
    setIsClearingStorage(true);
    setFileProgress({
      title: 'Clearing Browser Storage',
      phase: 'Removing saved ledger data…',
      percent: 45,
    });
    try {
      await yieldToMain();
      await clearBrowserLedger();
      setFileProgress({
        title: 'Clearing Browser Storage',
        phase: 'Resetting workspace…',
        percent: 90,
      });
      await yieldToMain();
      const empty = createEmptyLedger('CAD');
      ledgerRef.current = empty;
      savedLocalLedgerRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedFileChangesRef.current = false;
      showWelcomeRef.current = true;

      setLedger(empty);
      setLastSavedLedger(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setBrowserSavedAt(null);
      setStorageError(null);
      setWelcomeNotice(null);
      isDarkRef.current = false;
      setIsDark(false);
      setShowWelcome(true);
      onAfterClearStorage?.();
      showToast('Browser storage cleared');
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to clear browser storage.'
      );
      return false;
    } finally {
      setIsClearingStorage(false);
      setFileProgress(null);
    }
  }, [onAfterClearStorage, showToast]);

  const startOverFromScratch = useCallback(async (): Promise<boolean> => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasPendingAutoSaveRef.current = false;
    setIsClearingStorage(true);
    try {
      await clearBrowserLedger({ preserveTheme: true });
      const fresh: LedgerDocument = {
        ...createEmptyLedger('CAD'),
        darkMode: isDarkRef.current,
      };
      ledgerRef.current = fresh;
      savedLocalLedgerRef.current = null;
      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      localFileNameRef.current = null;
      localFileSavedAtRef.current = null;
      hasUnsavedFileChangesRef.current = false;
      showWelcomeRef.current = false;

      setLedger(fresh);
      setLastSavedLedger(null);
      setUndoStack([]);
      setUnsavedChangesLog([]);
      setLocalFileHandle(null);
      setLocalFileName(null);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      setStorageError(null);
      setShowWelcome(false);
      onAfterClearStorage?.();
      await persistNowToBrowser();
      showToast('Started a fresh blank ledger');
      return true;
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to start over from scratch.'
      );
      return false;
    } finally {
      setIsClearingStorage(false);
    }
  }, [onAfterClearStorage, persistNowToBrowser, showToast]);

  const applyLoadedLocalFile = useCallback(
    async (result: LoadedLocalFileResult, onLoaded?: () => void) => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      hasPendingAutoSaveRef.current = false;

      // Clear existing browser storage state first before applying the newly loaded ledger
      setFileProgress({
        title: 'Loading Ledger Backup',
        phase: 'Clearing browser storage…',
        percent: 92,
      });
      await yieldToMain();
      await clearBrowserLedger({ preserveTheme: typeof result.ledger.darkMode !== 'boolean' });

      undoStackRef.current = [];
      unsavedChangesLogRef.current = [];
      setUndoStack([]);
      setUnsavedChangesLog([]);

      ledgerRef.current = result.ledger;
      savedLocalLedgerRef.current = result.ledger;
      localFileNameRef.current = result.fileName;
      localFileSavedAtRef.current = null;
      hasUnsavedFileChangesRef.current = false;
      showWelcomeRef.current = false;

      setLedger(result.ledger);
      setLastSavedLedger(result.ledger);
      setLocalFileHandle(result.fileHandle);
      setLocalFileName(result.fileName);
      setLocalFileSavedAt(null);
      setHasUnsavedFileChanges(false);
      if (typeof result.ledger.darkMode === 'boolean') {
        isDarkRef.current = result.ledger.darkMode;
        setIsDark(result.ledger.darkMode);
        saveStoredTheme(result.ledger.darkMode);
      }

      setWelcomeNotice(null);
      setStorageError(null);
      setShowWelcome(false);
      onLoaded?.();
      setFileProgress({
        title: 'Loading Ledger Backup',
        phase: 'Saving to browser storage…',
        percent: 97,
      });
      await yieldToMain();
      await persistNowToBrowser();

      showToast(
        `Loaded ${result.fileName} (${result.ledger.transactions.length.toLocaleString()} tx)`,
        false
      );
    },
    [persistNowToBrowser, showToast]
  );

  const reportFileError = useCallback(
    (err: unknown, fallback: string) => {
      const msg = err instanceof Error ? err.message : fallback;
      if (showWelcomeRef.current) setWelcomeNotice(msg);
      else setStorageError(msg);
      showToast(msg);
    },
    [showToast]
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
        setWelcomeNotice(null);
        setStorageError(null);
        try {
          const result = await openLedgerWithNativePicker((update) =>
            setFileProgress({ title: 'Loading Ledger Backup', ...update })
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
          reportFileError(err, 'Unable to load the selected file.');
        } finally {
          setIsFileBusy(false);
          setFileProgress(null);
        }
        return;
      }

      triggerFallbackFileInput();
    },
    [applyLoadedLocalFile, reportFileError, triggerFallbackFileInput]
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
      setWelcomeNotice(null);
      setStorageError(null);
      setFileProgress({
        title: 'Loading Ledger Backup',
        phase: `Opening ${file.name}…`,
        percent: 3,
      });
      try {
        const parsed = await parseLedgerFromFile(file, (update) =>
          setFileProgress({ title: 'Loading Ledger Backup', ...update })
        );
        await applyLoadedLocalFile(
          {
            ledger: parsed,
            fileName: file.name,
            fileHandle: null,
          },
          resolvedOnLoaded
        );
      } catch (err) {
        reportFileError(err, 'Unable to read the selected file.');
      } finally {
        inputEl.value = '';
        setIsFileBusy(false);
        setFileProgress(null);
      }
    },
    [applyLoadedLocalFile, reportFileError]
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
        const snapshotToSave: LedgerDocument =
          typeof ledgerRef.current.darkMode === 'boolean'
            ? ledgerRef.current
            : { ...ledgerRef.current, darkMode: isDarkRef.current };
        const suggested = customFileName || localFileName || DEFAULT_LEDGER_FILENAME;
        const result = await saveLedgerToLocalFile(snapshotToSave, {
          fileHandle: mode === 'picker' && forceSaveAs ? null : localFileHandle,
          suggestedName: suggested,
          forceSaveAs,
          forcePicker: mode === 'picker',
          forceDownload: mode === 'download',
          onProgress: (update) =>
            setFileProgress({ title: 'Saving Ledger Backup', ...update }),
        });
        if (!result) return;

        localFileNameRef.current = result.fileName;
        localFileSavedAtRef.current = result.savedAt;
        hasUnsavedFileChangesRef.current = false;
        savedLocalLedgerRef.current = snapshotToSave;
        unsavedChangesLogRef.current = [];

        setLastSavedLedger(snapshotToSave);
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
        const msg = err instanceof Error ? err.message : 'Failed to save ledger to file.';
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
    ledgerRef.current = entry.snapshot;
    const unsaved = entry.snapshot !== savedLocalLedgerRef.current;
    const nextLog = unsaved ? unsavedChangesLogRef.current.slice(0, -1) : [];
    unsavedChangesLogRef.current = nextLog;
    hasUnsavedFileChangesRef.current = unsaved;
    setUndoStack(nextStack);
    setUnsavedChangesLog(nextLog);
    setLedger(entry.snapshot);
    setHasUnsavedFileChanges(unsaved);
    if (typeof entry.snapshot.darkMode === 'boolean') {
      isDarkRef.current = entry.snapshot.darkMode;
      setIsDark(entry.snapshot.darkMode);
      saveStoredTheme(entry.snapshot.darkMode);
    }
    showToast(`Undid: ${entry.label}`);
  }, [showToast]);

  // Global Ctrl+Z / Cmd+Z shortcut (ignored inside text inputs/selects)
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

      if (showWelcome || isHydratingStorage || undoStackRef.current.length === 0) {
        return;
      }

      e.preventDefault();
      handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActiveApp, showWelcome, isHydratingStorage, handleUndo]);

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  return {
    isHydratingStorage,
    showWelcome,
    welcomeNotice,
    isDark,
    handleSetDarkMode,
    handleToggleDark,
    ledger,
    lastSavedLedger,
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
    handleGetStarted,
    clearBrowserStorage,
    startOverFromScratch,
    requestLoadFromFile,
    handleLocalFileInputChange,
    handleSaveToLocalFile,
    updateLedger,
    handleUndo,
  };
}
