import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearBrowserLedger,
  loadBrowserLedger,
  loadStoredTheme,
  saveBrowserLedger,
  saveStoredTheme,
} from "../services/browserStorage";
import {
  canUseNativeOpenPicker,
  DEFAULT_LEDGER_FILENAME,
  openLedgerWithNativePicker,
  parseLedgerFromFile,
  saveLedgerToLocalFile,
} from "../services/localFile";
import type { LedgerDocument } from "../types/finance";
import { createEmptyLedger } from "../utils/defaults";
import {
  type DocumentUndoEntry,
  useDocumentPersistence,
} from "./useDocumentPersistence";

export type UndoEntry = DocumentUndoEntry<LedgerDocument>;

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
  const [isDark, setIsDark] = useState<boolean>(() => loadStoredTheme());
  const isDarkRef = useRef<boolean>(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const syncThemeFromLedger = useCallback((doc: LedgerDocument) => {
    if (typeof doc.darkMode === "boolean") {
      isDarkRef.current = doc.darkMode;
      setIsDark(doc.darkMode);
      saveStoredTheme(doc.darkMode);
    }
  }, []);

  const persistence = useDocumentPersistence<LedgerDocument>({
    isActiveApp,
    defaultFileName: DEFAULT_LEDGER_FILENAME,
    showToast,
    createEmptyDoc: () => createEmptyLedger("CAD"),
    createFreshDoc: () => ({
      ...createEmptyLedger("CAD"),
      darkMode: isDarkRef.current,
    }),
    prepareDocForSave: (doc) =>
      typeof doc.darkMode === "boolean"
        ? doc
        : { ...doc, darkMode: isDarkRef.current },
    loadBrowserDoc: async () => {
      const stored = await loadBrowserLedger();
      if (!stored) return null;
      return {
        doc: stored.ledger,
        localFileName: stored.localFileName,
        localFileSavedAt: stored.localFileSavedAt,
        hasUnsavedFileChanges: stored.hasUnsavedFileChanges,
        unsavedChangesLog: stored.unsavedChangesLog,
        browserSavedAt: stored.browserSavedAt,
      };
    },
    saveBrowserDoc: ({
      doc,
      localFileName,
      localFileSavedAt,
      hasUnsavedFileChanges,
      unsavedChangesLog,
    }) =>
      saveBrowserLedger({
        ledger: doc,
        localFileName,
        localFileSavedAt,
        hasUnsavedFileChanges,
        unsavedChangesLog,
      }),
    clearBrowserDoc: (mode, loadedDoc) => {
      if (mode === "fresh") {
        return clearBrowserLedger({ preserveTheme: true });
      }
      if (mode === "load") {
        return clearBrowserLedger({
          preserveTheme: typeof loadedDoc?.darkMode !== "boolean",
        });
      }
      return clearBrowserLedger();
    },
    canUseNativeOpenPicker,
    openWithNativePicker: async (onProgress) => {
      const loaded = await openLedgerWithNativePicker(onProgress);
      if (!loaded) return null;
      return {
        doc: loaded.ledger,
        fileName: loaded.fileName,
        fileHandle: loaded.fileHandle,
      };
    },
    parseFromFile: parseLedgerFromFile,
    saveToLocalFile: saveLedgerToLocalFile,
    routeHydrateErrorToWelcome: true,
    onHydratedDoc: syncThemeFromLedger,
    onLoadedDoc: syncThemeFromLedger,
    onUndoDoc: syncThemeFromLedger,
    onAfterClear: () => {
      isDarkRef.current = false;
      setIsDark(false);
      onAfterClearStorage?.();
    },
    onAfterFresh: onAfterClearStorage,
    messages: {
      loadProgressTitle: "Loading Ledger Backup",
      saveProgressTitle: "Saving Ledger Backup",
      clearPhaseLabel: "Removing saved ledger data…",
      readBrowserError: "Unable to read saved browser storage.",
      saveBrowserError: "Unable to save ledger to browser storage.",
      clearBrowserError: "Unable to clear browser storage.",
      clearToast: "Browser storage cleared",
      startFreshError: "Unable to start over from scratch.",
      startFreshToast: "Started a fresh blank ledger",
      loadFileError: "Unable to load the selected file.",
      readFileError: "Unable to read the selected file.",
      saveFileError: "Failed to save ledger to file.",
      defaultEditLabel: "Edit ledger",
      formatLoadedToast: (result) =>
        `Loaded ${result.fileName} (${result.doc.transactions.length.toLocaleString()} tx)`,
    },
  });

  const handleSetDarkMode = useCallback(
    (next: boolean) => {
      if (isDarkRef.current === next && persistence.doc.darkMode === next)
        return;
      isDarkRef.current = next;
      setIsDark(next);
      saveStoredTheme(next);
      persistence.updateDoc(
        (prev) => (prev.darkMode === next ? prev : { ...prev, darkMode: next }),
        next ? "Switch to dark mode" : "Switch to light mode",
      );
    },
    [persistence.doc.darkMode, persistence.updateDoc],
  );

  const handleToggleDark = useCallback(() => {
    handleSetDarkMode(!isDarkRef.current);
  }, [handleSetDarkMode]);

  const handleGetStarted = useCallback(() => {
    persistence.enterWorkspace();
  }, [persistence.enterWorkspace]);

  return {
    isHydratingStorage: persistence.isHydratingStorage,
    showWelcome: !persistence.hasEnteredWorkspace,
    welcomeNotice: persistence.welcomeNotice,
    isDark,
    handleSetDarkMode,
    handleToggleDark,
    ledger: persistence.doc,
    lastSavedLedger: persistence.lastSavedDoc,
    unsavedChangesLog: persistence.unsavedChangesLog,
    undoStack: persistence.undoStack,
    localFileInputRef: persistence.localFileInputRef,
    localFileHandle: persistence.localFileHandle,
    localFileName: persistence.localFileName,
    localFileSavedAt: persistence.localFileSavedAt,
    hasUnsavedFileChanges: persistence.hasUnsavedFileChanges,
    browserSavedAt: persistence.browserSavedAt,
    isFileBusy: persistence.isFileBusy,
    storageError: persistence.storageError,
    clearStorageError: persistence.clearStorageError,
    isClearingStorage: persistence.isClearingStorage,
    fileProgress: persistence.fileProgress,
    handleGetStarted,
    clearBrowserStorage: persistence.clearBrowserStorage,
    startOverFromScratch: persistence.startOverFromScratch,
    requestLoadFromFile: persistence.requestLoadFromFile,
    handleLocalFileInputChange: persistence.handleLocalFileInputChange,
    handleSaveToLocalFile: persistence.handleSaveToLocalFile,
    updateLedger: persistence.updateDoc,
    handleUndo: persistence.handleUndo,
  };
}
