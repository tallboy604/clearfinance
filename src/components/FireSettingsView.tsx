import { useMemo } from 'react';
import { Database, Palette, Trash2 } from 'lucide-react';
import { formatApproximateBytes } from '../services/browserStorage';
import { FireAssumptions, FireDocument } from '../types/fire';
import { FireSettingsSubTab } from '../utils/urlRouting';
import { SubpageTabs } from './SubpageTabs';

const FIRE_SETTINGS_TABS: Array<{
  id: FireSettingsSubTab;
  label: string;
  shortLabel?: string;
  description: string;
  icon: typeof Palette;
}> = [
  {
    id: 'display',
    label: 'Display',
    description: 'Choose shared light/dark theme, display currency, and trajectory scale',
    icon: Palette,
  },
  {
    id: 'storage',
    label: 'Storage',
    description: 'Manage automatic browser storage for ClearFIRE on this device',
    icon: Database,
  },
];

interface FireSettingsViewProps {
  fireDoc: FireDocument;
  subTab: FireSettingsSubTab;
  onSelectSubTab: (tab: FireSettingsSubTab) => void;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  browserSavedAt: string | null;
  isFileBusy: boolean;
  onRequestClearBrowserStorage: () => void;
  onUpdateAssumptions: (updater: (prev: FireAssumptions) => FireAssumptions, label?: string) => void;
  onChangeCurrency: (currency: string) => void;
}

export function FireSettingsView({
  fireDoc,
  subTab,
  onSelectSubTab,
  isDark,
  onSetDarkMode,
  browserSavedAt,
  isFileBusy,
  onRequestClearBrowserStorage,
  onUpdateAssumptions,
  onChangeCurrency,
}: FireSettingsViewProps) {
  const { assumptions, currency } = fireDoc;
  const activeMeta = FIRE_SETTINGS_TABS.find((t) => t.id === subTab) ?? FIRE_SETTINGS_TABS[0];

  const approxStorageSize = useMemo(() => {
    try {
      const bytes = new Blob([JSON.stringify(fireDoc)]).size;
      return formatApproximateBytes(bytes);
    } catch {
      return '';
    }
  }, [fireDoc]);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          ClearFIRE Settings
        </h1>
        <SubpageTabs
          ariaLabel="Select ClearFIRE settings section"
          tabs={FIRE_SETTINGS_TABS}
          activeId={subTab}
          onSelect={onSelectSubTab}
        />
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
          {activeMeta.label}
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {activeMeta.description}
        </span>
      </div>

      {/* Display Tab */}
      {subTab === 'display' && (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80">
          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Suite Appearance
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Shared across both ClearCashflow and ClearFIRE on this device.
              </p>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => onSetDarkMode(false)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  !isDark
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => onSetDarkMode(true)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  isDark
                    ? 'bg-[#161D22] text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Dark
              </button>
            </div>
          </div>

          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Display Currency
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Used to format projections, portfolio assets, and worksheets
              </p>
            </div>
            <select
              aria-label="Select FIRE display currency"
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
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Projection Dollar Basis
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Show figures in Real (today&apos;s purchasing power) or Nominal future dollars
              </p>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() =>
                  onUpdateAssumptions(
                    (prev) => ({ ...prev, displayInRealDollars: true }),
                    'Show real today dollars'
                  )
                }
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  assumptions.displayInRealDollars
                    ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Real (Today&apos;s $)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateAssumptions(
                    (prev) => ({ ...prev, displayInRealDollars: false }),
                    'Show nominal future dollars'
                  )
                }
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  !assumptions.displayInRealDollars
                    ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Nominal ($)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Storage Tab */}
      {subTab === 'storage' && (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                ClearFIRE Browser Storage (Auto-Saved)
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {browserSavedAt
                  ? `Last saved to browser: ${new Date(browserSavedAt).toLocaleString()}`
                  : 'Changes auto-save separately from your ClearCashflow ledger on this device.'}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                {fireDoc.portfolio.assets.length} portfolio assets · {fireDoc.accounts.length}{' '}
                accounts · {fireDoc.institutions.length} institutions ·{' '}
                {fireDoc.lifeEvents.length} life events
                {approxStorageSize ? ` · ${approxStorageSize}` : ''}
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Clearing ClearFIRE browser storage keeps your ClearCashflow ledger and saved .cfire.json files untouched.
            </span>
            <button
              type="button"
              disabled={isFileBusy}
              onClick={onRequestClearBrowserStorage}
              className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ClearFIRE Browser Storage
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
