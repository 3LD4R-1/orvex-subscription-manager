<script lang="ts">
  import { CURRENCIES } from '../lib/currencies';
  import {
    exportAllData,
    importAllData,
    clearAllData,
    updateSettings,
    type OrvexSettings,
    type ReminderLeadDays,
  } from '../lib/storage';

  export let settings: OrvexSettings;
  export let onClose: () => void;
  export let onDataMutated: () => Promise<void> | void;

  let statusMessage = '';
  let statusType: 'success' | 'error' = 'success';
  let confirmingClear = false;
  let busy = false;
  let fileInput: HTMLInputElement | null = null;

  let selectedCurrency = settings.defaultCurrency || 'USD';
  let smartDetection = settings.smartDetectionEnabled ?? true;
  let reminderLeadDays: ReminderLeadDays = settings.reminderLeadDays ?? 3;

  function showBanner(msg: string, type: 'success' | 'error' = 'success') {
    statusMessage = msg;
    statusType = type;
  }

  async function handleCurrencyChange() {
    await updateSettings({ defaultCurrency: selectedCurrency });
    await onDataMutated();
    showBanner(`Default currency updated to ${selectedCurrency}.`, 'success');
  }

  async function handleLeadTimeChange() {
    const numeric = Number(reminderLeadDays) as ReminderLeadDays;
    await updateSettings({ reminderLeadDays: numeric });
    await onDataMutated();
    showBanner(
      numeric === 0
        ? 'Renewal reminders turned off.'
        : `Renewal reminders set to ${numeric} ${numeric === 1 ? 'day' : 'days'} before billing.`,
      'success'
    );
  }

  async function handleDetectionToggle() {
    smartDetection = !smartDetection;
    await updateSettings({ smartDetectionEnabled: smartDetection });
    await onDataMutated();
    showBanner(
      smartDetection
        ? 'Smart checkout detection enabled.'
        : 'Smart checkout detection paused.',
      'success'
    );
  }

  async function handleExport() {
    busy = true;
    try {
      const payload = await exportAllData();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orvex-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showBanner(`Exported ${payload.obligations.length} obligation(s) to JSON.`, 'success');
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      busy = false;
    }
  }

  function triggerImportPicker() {
    fileInput?.click();
  }

  async function handleImportFile(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    busy = true;
    try {
      const text = await file.text();
      const result = await importAllData(text);
      await onDataMutated();
      showBanner(
        `Imported ${result.obligationsCount} obligation(s) across ${result.categoriesCount} categories.`,
        'success'
      );
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Failed to import JSON.', 'error');
    } finally {
      target.value = '';
      busy = false;
    }
  }

  async function handleConfirmClear() {
    busy = true;
    try {
      await clearAllData();
      confirmingClear = false;
      selectedCurrency = 'USD';
      smartDetection = true;
      reminderLeadDays = 3;
      await onDataMutated();
      showBanner('All local obligations and custom categories have been cleared.', 'success');
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Failed to clear data.', 'error');
    } finally {
      busy = false;
    }
  }
</script>

<div class="w-full max-w-full space-y-4">
  <div class="flex items-center justify-between gap-2">
    <div class="flex items-center gap-2 min-w-0">
      <button
        type="button"
        on:click={onClose}
        aria-label="Back to Dashboard"
        title="Back to Dashboard"
        class="min-w-[36px] min-h-[36px] p-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors shrink-0"
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <h2 class="text-base font-bold text-slate-900 truncate">Settings & Data</h2>
    </div>
    <span class="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">
      100% Local Storage
    </span>
  </div>

  {#if statusMessage}
    <div
      class="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start justify-between gap-2 {statusType === 'success'
        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
        : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'}"
      role="status"
    >
      <span class="min-w-0 break-words">{statusMessage}</span>
      <button
        type="button"
        on:click={() => (statusMessage = '')}
        aria-label="Dismiss notification"
        class="shrink-0 px-1.5 py-0.5 text-sm leading-none text-current opacity-60 hover:opacity-100"
      >
        &times;
      </button>
    </div>
  {/if}

  <!-- Preferences Card -->
  <section class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-4">
    <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">Preferences</h3>

    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <label for="default-currency-select" class="block text-sm font-medium text-slate-800">
          Default Currency
        </label>
        <p class="text-xs text-slate-500">Pre-selected when logging new entries</p>
      </div>
      <select
        id="default-currency-select"
        bind:value={selectedCurrency}
        on:change={handleCurrencyChange}
        class="shrink-0 min-h-[40px] px-2.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {#each CURRENCIES as curr}
          <option value={curr.code}>{curr.code} ({curr.symbol.trim()})</option>
        {/each}
      </select>
    </div>

    <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
      <div class="min-w-0">
        <label for="reminder-lead-select" class="block text-sm font-medium text-slate-800">
          Reminder Lead Time
        </label>
        <p class="text-xs text-slate-500">Local alert before renewal due dates</p>
      </div>
      <select
        id="reminder-lead-select"
        bind:value={reminderLeadDays}
        on:change={handleLeadTimeChange}
        class="shrink-0 min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <option value={0}>Off</option>
        <option value={1}>1 day before</option>
        <option value={3}>3 days before</option>
        <option value={7}>7 days before</option>
      </select>
    </div>

    <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-800">Smart Checkout Detection</p>
        <p class="text-xs text-slate-500">Prompt to save recurring plans on checkout pages</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={smartDetection}
        aria-label="Toggle Smart Checkout Detection"
        on:click={handleDetectionToggle}
        class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 {smartDetection
          ? 'bg-indigo-600'
          : 'bg-slate-300'}"
      >
        <span
          class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 {smartDetection
            ? 'translate-x-5'
            : 'translate-x-0'}"
        ></span>
      </button>
    </div>
  </section>

  <!-- Data Portability Card -->
  <section class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-3">
    <div>
      <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">Data Portability</h3>
      <p class="text-xs text-slate-500 mt-1">
        Your financial data never leaves your browser. Back up or restore via JSON anytime.
      </p>
    </div>

    <div class="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5 pt-1">
      <button
        type="button"
        disabled={busy}
        on:click={handleExport}
        class="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 ring-1 ring-inset ring-indigo-200/80 transition-colors disabled:opacity-50"
      >
        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" x2="12" y1="15" y2="3" />
        </svg>
        <span>Export Data (JSON)</span>
      </button>

      <button
        type="button"
        disabled={busy}
        on:click={triggerImportPicker}
        class="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 ring-1 ring-inset ring-slate-200 transition-colors disabled:opacity-50"
      >
        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" x2="12" y1="3" y2="15" />
        </svg>
        <span>Import Data (JSON)</span>
      </button>

      <input
        bind:this={fileInput}
        type="file"
        accept=".json,application/json"
        on:change={handleImportFile}
        class="hidden"
        aria-label="Import Orvex JSON file"
      />
    </div>
  </section>

  <!-- Danger Zone -->
  <section class="bg-white rounded-2xl p-4 border border-rose-200/70 shadow-sm space-y-3">
    <h3 class="text-xs font-semibold uppercase tracking-wider text-rose-500">Danger Zone</h3>

    {#if !confirmingClear}
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-slate-600 flex-1 min-w-[170px]">
          Permanently erase all saved subscriptions, obligations, and custom categories.
        </p>
        <button
          type="button"
          disabled={busy}
          on:click={() => (confirmingClear = true)}
          class="shrink-0 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 ring-1 ring-inset ring-rose-200 transition-colors"
        >
          Clear All Data
        </button>
      </div>
    {:else}
      <div class="rounded-xl bg-rose-50/80 p-3 border border-rose-200 space-y-3">
        <p class="text-xs font-semibold text-rose-900">
          Are you sure you want to clear all data? This cannot be undone unless you exported a JSON backup.
        </p>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            on:click={() => (confirmingClear = false)}
            class="min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            on:click={handleConfirmClear}
            class="min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
          >
            Yes, Erase Everything
          </button>
        </div>
      </div>
    {/if}
  </section>
</div>
