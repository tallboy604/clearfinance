import * as XLSX from 'xlsx';
import { SLICE_BUDGET_MS, yieldToMain } from './importers';
import type { TaskProgressCallback } from '../components/TaskProgressOverlay';

export interface ParsedHistoricalCashflowRow {
  year: number;
  expenses: number;
  income: number;
  savings: number;
  note: string;
}

function parseNumericCell(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;
  const cleaned = val.replace(/[$,\s]/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function readFileArrayBufferWithProgress(
  file: File,
  onProgress?: TaskProgressCallback,
  startPct = 5,
  endPct = 35
): Promise<ArrayBuffer> {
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
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error(`Unable to read "${file.name}".`));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error(`Unable to read "${file.name}".`));
    };
    reader.readAsArrayBuffer(file);
  });
}

async function readSpreadsheetRows(
  file: File,
  onProgress?: TaskProgressCallback
): Promise<unknown[][]> {
  const buf = await readFileArrayBufferWithProgress(file, onProgress, 5, 35);
  onProgress?.({ phase: 'Parsing workbook…', percent: 45 });
  await yieldToMain();
  const workbook = XLSX.read(buf, { type: 'array', cellDates: true });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];
  onProgress?.({ phase: 'Reading sheet rows…', percent: 62 });
  await yieldToMain();
  const sheet = workbook.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
}

export async function parseHistoricalCashflowSpreadsheet(
  file: File,
  onProgress?: TaskProgressCallback
): Promise<ParsedHistoricalCashflowRow[]> {
  const rows = await readSpreadsheetRows(file, onProgress);
  if (rows.length < 2) {
    throw new Error('Spreadsheet must include a header row and at least one data row.');
  }

  const header = rows[0].map((cell) => String(cell ?? '').trim().toLowerCase());
  const yearIdx = header.findIndex((h) => h === '' || h.includes('year') || h.includes('date'));
  const expIdx = header.findIndex((h) => h.includes('expense') || h.includes('spend'));
  const incIdx = header.findIndex((h) => h.includes('income') || h.includes('earn'));
  const savIdx = header.findIndex((h) => h.includes('saving'));
  const noteIdx = header.findIndex((h) => h.includes('note') || h.includes('comment'));

  if (expIdx < 0 && incIdx < 0) {
    throw new Error(
      'Could not find Expenses or Income columns. Expected columns like Year, Expenses, Income, Savings, Note.'
    );
  }

  const totalRows = rows.length - 1;
  onProgress?.({
    phase: 'Extracting annual rows…',
    percent: 70,
    processed: 0,
    total: totalRows,
  });

  const results: ParsedHistoricalCashflowRow[] = [];
  let sliceStart = performance.now();
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row && !row.every((c) => String(c ?? '').trim() === '')) {
      const rawYear = yearIdx >= 0 ? parseNumericCell(row[yearIdx]) : null;
      if (rawYear && rawYear >= 1900 && rawYear <= 2200) {
        const expenses = expIdx >= 0 ? Math.abs(parseNumericCell(row[expIdx]) ?? 0) : 0;
        const income = incIdx >= 0 ? Math.abs(parseNumericCell(row[incIdx]) ?? 0) : 0;
        const savings =
          savIdx >= 0 ? parseNumericCell(row[savIdx]) ?? income - expenses : income - expenses;
        const note = noteIdx >= 0 ? String(row[noteIdx] ?? '').trim() : '';

        results.push({
          year: Math.round(rawYear),
          expenses,
          income,
          savings,
          note,
        });
      }
    }

    if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
      const pct = Math.round(70 + (i / totalRows) * 28);
      onProgress?.({
        phase: 'Extracting annual rows…',
        percent: pct,
        processed: i,
        total: totalRows,
      });
      await yieldToMain();
      sliceStart = performance.now();
    }
  }

  onProgress?.({
    phase: 'Finalizing preview…',
    percent: 100,
    processed: totalRows,
    total: totalRows,
  });

  if (results.length === 0) {
    throw new Error('No valid annual cashflow rows found in this spreadsheet.');
  }

  return results.sort((a, b) => a.year - b.year);
}
