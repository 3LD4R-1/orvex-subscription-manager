<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ensureStorageDefaults,
    getObligations,
    subscribeStorageChanges,
    DEFAULT_SETTINGS,
    type Category,
    type Obligation,
    type OrvexSettings,
  } from './lib/storage';

  import Dashboard from './components/Dashboard.svelte';
  import ManualEntryForm from './components/ManualEntryForm.svelte';
  import SettingsModal from './components/SettingsModal.svelte';

  type ViewMode = 'dashboard' | 'form' | 'settings';

  let currentView: ViewMode = 'dashboard';
  let obligations: Obligation[] = [];
  let categories: Category[] = [];
  let settings: OrvexSettings = { ...DEFAULT_SETTINGS };
  let editingItem: Obligation | null = null;
  let ready = false;

  async function refreshAll() {
    const state = await ensureStorageDefaults();
    categories = state.categories;
    settings = state.settings;
    obligations = await getObligations();
    ready = true;
  }

  onMount(() => {
    refreshAll();
    const unsubscribe = subscribeStorageChanges(() => {
      refreshAll();
    });
    return () => unsubscribe();
  });

  function openAddForm() {
    editingItem = null;
    currentView = 'form';
  }

  function openEditForm(item: Obligation) {
    editingItem = item;
    currentView = 'form';
  }

  async function handleSaved() {
    editingItem = null;
    await refreshAll();
    currentView = 'dashboard';
  }
</script>

<main class="w-full sm:w-[380px] max-w-full mx-auto h-full flex-1 flex flex-col bg-slate-50 text-slate-900 overflow-x-hidden">
  <!-- Sleek Orvex Top Header -->
  <header class="bg-white/95 backdrop-blur border-b border-slate-200/80 px-3.5 sm:px-4 py-2.5 flex justify-between items-center gap-2 sticky top-0 z-20">
    <button
      type="button"
      on:click={() => {
        editingItem = null;
        currentView = 'dashboard';
      }}
      class="min-h-[40px] flex items-center gap-2.5 text-left group focus:outline-none min-w-0"
    >
      <img
        src="/icons/icon-48.png"
        alt="Orvex logo"
        class="w-7 h-7 rounded-lg shadow-sm shrink-0"
      />
      <div class="leading-tight min-w-0">
        <span class="block text-base font-extrabold tracking-tight text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
          Orvex
        </span>
        <span class="block text-[10px] font-medium text-slate-400 truncate">
          Subscription Manager
        </span>
      </div>
    </button>

    <button
      type="button"
      on:click={() => (currentView = currentView === 'settings' ? 'dashboard' : 'settings')}
      aria-label="Open Settings"
      title="Settings, Export & Import"
      class="shrink-0 min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors {currentView === 'settings'
        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}"
    >
      <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <span>Settings</span>
    </button>
  </header>

  <div class="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-4">
    {#if !ready}
      <div class="flex items-center justify-center h-full min-h-[240px]">
        <div class="w-6 h-6 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></div>
      </div>
    {:else if currentView === 'settings'}
      <SettingsModal
        {settings}
        onClose={() => (currentView = 'dashboard')}
        onDataMutated={refreshAll}
      />
    {:else if currentView === 'form'}
      <ManualEntryForm
        {categories}
        {settings}
        {editingItem}
        onCancel={() => {
          editingItem = null;
          currentView = 'dashboard';
        }}
        onSaved={handleSaved}
      />
    {:else}
      <Dashboard
        {obligations}
        {categories}
        {settings}
        onAdd={openAddForm}
        onEdit={openEditForm}
        onRefresh={refreshAll}
      />
    {/if}
  </div>
</main>
