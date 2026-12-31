import {
  canUseNativeOpenPicker,
  clearFireBrowserDoc,
  DEFAULT_FIRE_FILENAME,
  loadFireBrowserDoc,
  openFireDocWithNativePicker,
  parseFireDocFromFile,
  saveFireBrowserDoc,
  saveFireDocToLocalFile,
} from "../services/fireStorage";
import type { FireDocument } from "../types/fire";
import { createEmptyFireDocument } from "../utils/fireDefaults";
import {
  type DocumentUndoEntry,
  useDocumentPersistence,
} from "./useDocumentPersistence";

export type FireUndoEntry = DocumentUndoEntry<FireDocument>;

interface UseFirePersistenceOptions {
  isActiveApp: boolean;
  showToast: (message: string, canUndo?: boolean) => void;
  defaultCurrency?: string;
}

export function useFirePersistence({
  isActiveApp,
  showToast,
  defaultCurrency = "CAD",
}: UseFirePersistenceOptions) {
  const persistence = useDocumentPersistence<FireDocument>({
    isActiveApp,
    defaultFileName: DEFAULT_FIRE_FILENAME,
    showToast,
    createEmptyDoc: () => createEmptyFireDocument(defaultCurrency),
    createFreshDoc: (prevDoc) => ({
      ...createEmptyFireDocument(defaultCurrency),
      ...(typeof prevDoc.darkMode === "boolean"
        ? { darkMode: prevDoc.darkMode }
        : {}),
    }),
    loadBrowserDoc: async () => {
      const stored = await loadFireBrowserDoc();
      if (!stored) return null;
      return {
        doc: stored.doc,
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
      saveFireBrowserDoc({
        doc,
        localFileName,
        localFileSavedAt,
        hasUnsavedFileChanges,
        unsavedChangesLog,
      }),
    clearBrowserDoc: () => clearFireBrowserDoc(),
    canUseNativeOpenPicker,
    openWithNativePicker: openFireDocWithNativePicker,
    parseFromFile: parseFireDocFromFile,
    saveToLocalFile: saveFireDocToLocalFile,
    canEnterOnUpdate: true,
    messages: {
      loadProgressTitle: "Loading ClearFIRE Plan",
      saveProgressTitle: "Saving ClearFIRE Plan",
      clearPhaseLabel: "Removing saved ClearFIRE data…",
      readBrowserError: "Unable to read saved ClearFIRE browser storage.",
      saveBrowserError: "Unable to save ClearFIRE plan to browser storage.",
      clearBrowserError: "Unable to clear ClearFIRE browser storage.",
      clearToast: "ClearFIRE browser storage cleared",
      startFreshError: "Unable to start over from scratch.",
      startFreshToast: "Started a fresh blank FIRE plan",
      loadFileError: "Unable to load the selected file.",
      readFileError: "Unable to read the selected file.",
      saveFileError: "Failed to save ClearFIRE file.",
      defaultEditLabel: "Edit FIRE plan",
      formatLoadedToast: (result) =>
        `Loaded ${result.fileName} (${result.doc.portfolio.assets.length} portfolio asset${
          result.doc.portfolio.assets.length === 1 ? "" : "s"
        })`,
    },
  });

  return {
    isHydratingFire: persistence.isHydratingStorage,
    hasEnteredFire: persistence.hasEnteredWorkspace,
    fireDoc: persistence.doc,
    lastSavedFireDoc: persistence.lastSavedDoc,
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
    enterFireWorkspace: persistence.enterWorkspace,
    clearFireStorage: persistence.clearBrowserStorage,
    startOverFromScratch: persistence.startOverFromScratch,
    requestLoadFromFile: persistence.requestLoadFromFile,
    handleLocalFileInputChange: persistence.handleLocalFileInputChange,
    handleSaveToLocalFile: persistence.handleSaveToLocalFile,
    updateFireDoc: persistence.updateDoc,
    handleUndo: persistence.handleUndo,
  };
}
