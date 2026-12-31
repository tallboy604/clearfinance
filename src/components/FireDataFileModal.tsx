import { useMemo } from "react";
import {
  DEFAULT_FIRE_FILENAME,
  ensureFireFileName,
  FIRE_FILE_EXTENSION,
} from "../services/fireStorage";
import type { FireDocument } from "../types/fire";
import {
  summarizeFireChangesSinceSave,
  type UnsavedChangeEntry,
} from "../utils/saveChangeSummary";
import { DataFileModalShell } from "./DataFileModalShell";

export interface FireDataFileModalProps {
  open: boolean;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasLocalFileHandle: boolean;
  hasUnsavedFileChanges: boolean;
  isFileBusy: boolean;
  fireDoc: FireDocument;
  lastSavedFireDoc?: FireDocument | null;
  unsavedChangesLog?: UnsavedChangeEntry[];
  onClose: () => void;
  onLoadFromFile: () => void;
  onSaveToFile: (
    customFileName?: string,
    forceSaveAs?: boolean,
    mode?: "picker" | "download" | "auto",
  ) => void;
  onStartOverFromScratch?: () => Promise<boolean | undefined> | undefined;
}

export function FireDataFileModal({
  open,
  localFileName,
  localFileSavedAt,
  hasLocalFileHandle,
  hasUnsavedFileChanges,
  isFileBusy,
  fireDoc,
  lastSavedFireDoc = null,
  unsavedChangesLog = [],
  onClose,
  onLoadFromFile,
  onSaveToFile,
  onStartOverFromScratch,
}: FireDataFileModalProps) {
  const changesSummary = useMemo(() => {
    if (!open || !hasUnsavedFileChanges) return null;
    return summarizeFireChangesSinceSave(
      lastSavedFireDoc,
      fireDoc,
      unsavedChangesLog,
    );
  }, [
    open,
    hasUnsavedFileChanges,
    lastSavedFireDoc,
    fireDoc,
    unsavedChangesLog,
  ]);

  const buildPreviewJson = useMemo(
    () => () => JSON.stringify(fireDoc, null, 2),
    [fireDoc],
  );

  return (
    <DataFileModalShell
      open={open}
      titleId="fire-data-file-modal-title"
      subtitle={`Load or save your ${FIRE_FILE_EXTENSION} FIRE plan file`}
      fileNameInputId="fire-file-name-input"
      defaultFileName={DEFAULT_FIRE_FILENAME}
      ensureFileName={ensureFireFileName}
      localFileName={localFileName}
      localFileSavedAt={localFileSavedAt}
      hasLocalFileHandle={hasLocalFileHandle}
      hasUnsavedFileChanges={hasUnsavedFileChanges}
      isFileBusy={isFileBusy}
      updatedAt={fireDoc.updatedAt}
      moreOptionsSummary="More options (Save As, Download, Preview)"
      badgeVariant="text"
      startOverEntityLabel="FIRE plan"
      confirmStartOverFallbackDetails={[
        `${fireDoc.portfolio.assets.length} portfolio asset(s)`,
        `${fireDoc.accounts.length} account(s)`,
        `${fireDoc.institutions.length} institution(s)`,
      ]}
      footerSummary={`${fireDoc.portfolio.assets.length} portfolio assets · ${fireDoc.accounts.length} accounts · ${fireDoc.institutions.length} institutions`}
      changesSummary={changesSummary}
      buildPreviewJson={buildPreviewJson}
      onClose={onClose}
      onLoadFromFile={onLoadFromFile}
      onSaveToFile={onSaveToFile}
      onStartOverFromScratch={onStartOverFromScratch}
    />
  );
}
