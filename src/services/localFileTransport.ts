import type { TaskProgressCallback } from '../components/TaskProgressOverlay';
import { downloadBlobFile } from '../utils/download';
import { yieldToMain } from '../utils/importers';

export interface LocalFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string | Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
  queryPermission?: (desc?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export interface PickerFileType {
  description?: string;
  accept: Record<string, string[]>;
}

export interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: PickerFileType[];
  }) => Promise<LocalFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: PickerFileType[];
  }) => Promise<LocalFileHandle>;
}

export interface SavedLocalFileResult {
  fileName: string;
  fileHandle: LocalFileHandle | null;
  method: 'handle' | 'download';
  savedAt: string;
}

export function isTopLevelWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export function canUseNativeOpenPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    isTopLevelWindow() &&
    typeof (window as PickerWindow).showOpenFilePicker === 'function'
  );
}

export function canUseNativeSavePicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    isTopLevelWindow() &&
    typeof (window as PickerWindow).showSaveFilePicker === 'function'
  );
}

export function readFileTextWithProgress(
  file: File,
  onProgress?: TaskProgressCallback,
  startPct = 5,
  endPct = 35
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    onProgress?.({ phase: `Reading ${file.name}…`, percent: startPct });
    reader.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const ratio = Math.min(1, event.loaded / event.total);
        const pct = Math.round(startPct + ratio * (endPct - startPct));
        onProgress?.({ phase: `Reading ${file.name}…`, percent: pct });
      }
    };
    reader.onload = () => {
      onProgress?.({ phase: `Reading ${file.name}…`, percent: endPct });
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error(`Unable to read "${file.name}".`));
    };
    reader.readAsText(file);
  });
}

export function getJsonPickerTypes(
  description: string,
  extensionLabel: string
): PickerFileType[] {
  return [
    {
      description: `${description} (${extensionLabel})`,
      accept: {
        'application/json': ['.json'],
      },
    },
  ];
}

export async function ensureFileHandleWritePermission(
  handle: LocalFileHandle
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const current = await handle.queryPermission({ mode: 'readwrite' });
      if (current === 'granted') return true;
    }
    if (handle.requestPermission) {
      const requested = await handle.requestPermission({ mode: 'readwrite' });
      return requested === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function openJsonDocumentWithNativePicker<T>({
  description,
  extensionLabel,
  parseFile,
  onProgress,
}: {
  description: string;
  extensionLabel: string;
  parseFile: (file: File, onProgress?: TaskProgressCallback) => Promise<T>;
  onProgress?: TaskProgressCallback;
}): Promise<{ data: T; fileName: string; fileHandle: LocalFileHandle } | null> {
  const pickerWin = window as PickerWindow;
  if (!pickerWin.showOpenFilePicker) {
    throw new Error('Native file picker is not supported in this browser.');
  }

  let handles: LocalFileHandle[];
  try {
    handles = await pickerWin.showOpenFilePicker({
      multiple: false,
      excludeAcceptAllOption: false,
      types: getJsonPickerTypes(description, extensionLabel),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }

  const handle = handles[0];
  if (!handle) return null;

  onProgress?.({ phase: `Opening ${handle.name}…`, percent: 3 });
  const file = await handle.getFile();
  const data = await parseFile(file, onProgress);

  return {
    data,
    fileName: handle.name || file.name,
    fileHandle: handle,
  };
}

export async function saveJsonDocumentToLocalFile({
  serialize,
  ensureFileName,
  description,
  extensionLabel,
  serializePhaseLabel,
  finalizePhaseLabel,
  options = {},
}: {
  serialize: () => string;
  ensureFileName: (name?: string | null) => string;
  description: string;
  extensionLabel: string;
  serializePhaseLabel: string;
  finalizePhaseLabel: string;
  options?: {
    fileHandle?: LocalFileHandle | null;
    suggestedName?: string;
    forceSaveAs?: boolean;
    forcePicker?: boolean;
    forceDownload?: boolean;
    checkWritePermission?: boolean;
    onProgress?: TaskProgressCallback;
  };
}): Promise<SavedLocalFileResult | null> {
  const suggestedName = ensureFileName(options.suggestedName);
  const { onProgress } = options;

  const triggerDownload = async (): Promise<SavedLocalFileResult> => {
    onProgress?.({ phase: serializePhaseLabel, percent: 25 });
    await yieldToMain();
    const content = serialize();
    onProgress?.({ phase: 'Preparing download…', percent: 85 });
    await yieldToMain();
    downloadBlobFile(content, suggestedName, 'application/json;charset=utf-8');
    onProgress?.({ phase: 'Complete', percent: 100 });
    return {
      fileName: suggestedName,
      fileHandle: null,
      method: 'download',
      savedAt: new Date().toISOString(),
    };
  };

  if (options.forceDownload) {
    return triggerDownload();
  }

  if (options.fileHandle && !options.forceSaveAs) {
    const allowed = options.checkWritePermission
      ? await ensureFileHandleWritePermission(options.fileHandle)
      : true;
    if (allowed) {
      try {
        onProgress?.({ phase: serializePhaseLabel, percent: 25 });
        await yieldToMain();
        const content = serialize();
        onProgress?.({ phase: `Writing ${options.fileHandle.name}…`, percent: 65 });
        const writable = await options.fileHandle.createWritable();
        await writable.write(content);
        onProgress?.({ phase: finalizePhaseLabel, percent: 95 });
        await writable.close();
        return {
          fileName: options.fileHandle.name,
          fileHandle: options.fileHandle,
          method: 'handle',
          savedAt: new Date().toISOString(),
        };
      } catch {
        if (!options.checkWritePermission) {
          // Fall through to picker/download when cached handle write fails
        }
      }
    }
  }

  if (canUseNativeSavePicker()) {
    const pickerWin = window as PickerWindow;
    try {
      const handle = await pickerWin.showSaveFilePicker!({
        suggestedName,
        excludeAcceptAllOption: false,
        types: getJsonPickerTypes(description, extensionLabel),
      });
      onProgress?.({ phase: serializePhaseLabel, percent: 25 });
      await yieldToMain();
      const content = serialize();
      onProgress?.({ phase: `Writing ${handle.name || suggestedName}…`, percent: 65 });
      const writable = await handle.createWritable();
      await writable.write(content);
      onProgress?.({ phase: finalizePhaseLabel, percent: 95 });
      await writable.close();
      return {
        fileName: handle.name || suggestedName,
        fileHandle: handle,
        method: 'handle',
        savedAt: new Date().toISOString(),
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return null;
      }
      if (options.forcePicker) {
        throw new Error(
          err instanceof Error
            ? `Device save dialog error: ${err.message}`
            : 'Could not open device save dialog. Your browser or embedded environment may restrict file system access.'
        );
      }
    }
  }

  return triggerDownload();
}
