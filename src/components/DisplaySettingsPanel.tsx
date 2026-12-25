import { Moon, Sun } from 'lucide-react';
import { LEDGER_FILE_DESCRIPTION, LEDGER_FILE_EXTENSION } from '../services/localFile';
import { TRANSACTIONS_PAGE_SIZE_OPTIONS } from '../utils/defaults';

export interface DisplaySettingsPanelProps {
  isDark: boolean;
  currency: string;
  pageSize: number;
  onSetDarkMode: (isDark: boolean) => void;
  onChangeCurrency: (currency: string) => void;
  onChangePageSize: (pageSize: number) => void;
}

export function DisplaySettingsPanel({
  isDark,
  currency,
  pageSize,
  onSetDarkMode,
  onChangeCurrency,
  onChangePageSize,
}: DisplaySettingsPanelProps) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80">
      <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose light or dark mode. Saved with your {LEDGER_FILE_DESCRIPTION} ({LEDGER_FILE_EXTENSION}) and browser storage.
          </p>
        </div>
        <div
          role="group"
          aria-label="Color theme"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl self-start sm:self-auto shrink-0"
        >
          <button
            type="button"
            aria-pressed={!isDark}
            onClick={() => onSetDarkMode(false)}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              !isDark
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            aria-pressed={isDark}
            onClick={() => onSetDarkMode(true)}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#161D22] text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </div>

      <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Display Currency
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Used to format amounts across reports and transactions
          </p>
        </div>
        <select
          aria-label="Select display currency"
          value={currency}
          onChange={(e) => onChangeCurrency(e.target.value)}
          className="min-h-[38px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 self-start sm:self-auto"
        >
          <option value="CAD">CAD ($)</option>
          <option value="USD">USD ($)</option>
          <option value="EUR">EUR (€)</option>
          <option value="GBP">GBP (£)</option>
        </select>
      </div>

      <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Transactions per page
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose how many transactions are shown per page. Saved with your {LEDGER_FILE_DESCRIPTION} ({LEDGER_FILE_EXTENSION}) and browser storage.
          </p>
        </div>
        <select
          aria-label="Select transactions per page"
          value={pageSize}
          onChange={(e) => onChangePageSize(Number(e.target.value))}
          className="min-h-[38px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100 self-start sm:self-auto cursor-pointer"
        >
          {TRANSACTIONS_PAGE_SIZE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt} per page
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
