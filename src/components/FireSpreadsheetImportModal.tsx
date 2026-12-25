import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { FireDocument } from '../types/fire';
import { formatCurrency } from '../utils/defaults';
import {
  ParsedHistoricalCashflowRow,
  parseHistoricalCashflowSpreadsheet,
} from '../utils/fireSpreadsheetImport';
import { ProgressBar, TaskProgressUpdate } from './TaskProgressOverlay';

interface FireSpreadsheetImportModalProps {
  open: boolean;
  fireDoc: FireDocument;
  onClose: () => void;
  onApplyCashflowBaseline: (annualIncome: number, annualExpenses: number, sourceNote: string) => void;
}

export function FireSpreadsheetImportModal({
  open,
  fireDoc,
  onClose,
  onApplyCashflowBaseline,
}: FireSpreadsheetImportModalProps) {
  const [fileName, setFileName] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);
  const [progress, setProgress] = useState<TaskProgressUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cashflowRows, setCashflowRows] = useState<ParsedHistoricalCashflowRow[] | null>(null);
  const [cashflowMetric, setCashflowMetric] = useState<'latest' | 'avg3' | 'avgAll'>('latest');

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFileName('');
    setProgress(null);
    setCashflowRows(null);
  }, [open]);

  if (!open) return null;

  const fmt = (val: number) => formatCurrency(val, fireDoc.currency, { wholeDollars: true });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsParsing(true);
    setProgress({ phase: `Reading ${file.name}…`, percent: 5 });
    setError(null);
    setFileName(file.name);
    setCashflowRows(null);

    try {
      const rows = await parseHistoricalCashflowSpreadsheet(file, (update) =>
        setProgress(update)
      );
      setCashflowRows(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse the selected spreadsheet.');
    } finally {
      setIsParsing(false);
      setProgress(null);
    }
  };

  const computeSelectedCashflow = (): { income: number; expenses: number; label: string } | null => {
    if (!cashflowRows || cashflowRows.length === 0) return null;
    if (cashflowMetric === 'latest') {
      const last = cashflowRows[cashflowRows.length - 1];
      return {
        income: Math.round(last.income),
        expenses: Math.round(last.expenses),
        label: `${last.year} actuals`,
      };
    }
    const subset = cashflowMetric === 'avg3' ? cashflowRows.slice(-3) : cashflowRows;
    const count = subset.length;
    const avgInc = subset.reduce((s, r) => s + r.income, 0) / count;
    const avgExp = subset.reduce((s, r) => s + r.expenses, 0) / count;
    return {
      income: Math.round(avgInc),
      expenses: Math.round(avgExp),
      label: `${count}-year average`,
    };
  };

  const selectedBaseline = computeSelectedCashflow();

  const handleConfirm = () => {
    if (!selectedBaseline) return;
    onApplyCashflowBaseline(
      selectedBaseline.income,
      selectedBaseline.expenses,
      `${fileName} (${selectedBaseline.label})`
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-spreadsheet-import-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="fire-spreadsheet-import-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Import Annual Cashflow Spreadsheet
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Seed your projection baseline from a CSV, XLSX, or XLS cashflow summary
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
          <label className="block border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50/60 dark:bg-[#13191D]">
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />
            <Upload className="w-6 h-6 mx-auto text-blue-600 dark:text-blue-400 mb-2" />
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {isParsing
                ? 'Reading spreadsheet…'
                : fileName
                ? `Selected: ${fileName}`
                : 'Choose a .csv, .xlsx, or .xls spreadsheet'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Expected headers: Year, Expenses, Income (plus optional Savings, Note)
            </p>
          </label>

          {isParsing && progress && (
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 p-3.5">
              <ProgressBar
                phase={progress.phase}
                percent={progress.percent}
                processed={progress.processed}
                total={progress.total}
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {cashflowRows && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Parsed {cashflowRows.length} annual record{cashflowRows.length === 1 ? '' : 's'}
                </div>
                <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-[11px]">
                  {(
                    [
                      { id: 'latest', label: 'Use Latest Year' },
                      { id: 'avg3', label: '3-Yr Avg' },
                      { id: 'avgAll', label: 'All-Yr Avg' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCashflowMetric(opt.id)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        cashflowMetric === opt.id
                          ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedBaseline && (
                <div className="grid grid-cols-2 gap-2.5 bg-slate-50 dark:bg-[#13191D] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Baseline Annual Income ({selectedBaseline.label})
                    </p>
                    <p className="font-mono tabular-nums font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {fmt(selectedBaseline.income)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Baseline Annual Expenses ({selectedBaseline.label})
                    </p>
                    <p className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                      {fmt(selectedBaseline.expenses)}
                    </p>
                  </div>
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 sticky top-0">
                    <tr>
                      <th className="text-left font-medium px-3 py-2">Year</th>
                      <th className="text-right font-medium px-3 py-2">Income</th>
                      <th className="text-right font-medium px-3 py-2">Expenses</th>
                      <th className="text-right font-medium px-3 py-2">Savings</th>
                      <th className="text-left font-medium px-3 py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {cashflowRows.map((row) => (
                      <tr key={row.year}>
                        <td className="px-3 py-1.5 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {row.year}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {fmt(row.income)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {fmt(row.expenses)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {fmt(row.savings)}
                        </td>
                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                          {row.note || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isParsing || !selectedBaseline}
            onClick={handleConfirm}
            className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0"
          >
            Apply Income &amp; Expense Baseline
          </button>
        </div>
      </div>
    </div>
  );
}
