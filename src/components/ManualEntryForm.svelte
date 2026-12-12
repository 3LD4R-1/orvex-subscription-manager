<script lang="ts">
  import { CURRENCIES, type BillingCycle } from '../lib/currencies';
  import { computeInitialNextBillingDate } from '../lib/dates';
  import {
    addObligation,
    updateObligation,
    addCategory,
    type Category,
    type CategoryColor,
    type Obligation,
    type OrvexSettings,
  } from '../lib/storage';

  export let categories: Category[] = [];
  export let settings: OrvexSettings;
  export let editingItem: Obligation | null = null;
  export let onCancel: () => void;
  export let onSaved: () => Promise<void> | void;

  let name = editingItem?.name ?? '';
  let amount: number | '' = editingItem ? editingItem.amount : '';
  let currency = editingItem?.currency ?? settings.defaultCurrency ?? 'USD';
  let cycle: BillingCycle = editingItem?.billing_cycle ?? 'monthly';
  let categoryId = editingItem?.category_id ?? categories[0]?.id ?? 'cat_subscriptions';
  let nextBillingDate = editingItem?.nextBillingDate ?? '';
  let reminderEnabled = editingItem?.reminderEnabled ?? true;

  let showNewCategory = false;
  let newCategoryName = '';
  let newCategoryColor: CategoryColor = 'violet';
  let saving = false;
  let errorMessage = '';

  const COLOR_CHOICES: { value: CategoryColor; dotClass: string; label: string }[] = [
    { value: 'violet', dotClass: 'bg-violet-500', label: 'Violet' },
    { value: 'cyan', dotClass: 'bg-cyan-500', label: 'Cyan' },
    { value: 'indigo', dotClass: 'bg-indigo-500', label: 'Indigo' },
    { value: 'emerald', dotClass: 'bg-emerald-500', label: 'Emerald' },
    { value: 'amber', dotClass: 'bg-amber-500', label: 'Amber' },
    { value: 'rose', dotClass: 'bg-rose-500', label: 'Rose' },
  ];

  function prefillNextCycleDate() {
    nextBillingDate = computeInitialNextBillingDate(cycle);
  }

  async function handleCreateCategory() {
    if (!newCategoryName.trim()) return;
    try {
      const created = await addCategory(newCategoryName, newCategoryColor);
      categories = [...categories.filter((c) => c.id !== created.id), created];
      categoryId = created.id;
      newCategoryName = '';
      showNewCategory = false;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Could not create category.';
    }
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    errorMessage = '';

    const numericAmount = Number(amount);
    if (!name.trim()) {
      errorMessage = 'Please enter a name.';
      return;
    }
    if (amount === '' || !Number.isFinite(numericAmount) || numericAmount < 0) {
      errorMessage = 'Please enter a valid non-negative amount.';
      return;
    }

    saving = true;
    try {
      if (editingItem) {
        await updateObligation(editingItem.id, {
          name: name.trim(),
          amount: numericAmount,
          currency,
          billing_cycle: cycle,
          category_id: categoryId,
          nextBillingDate: nextBillingDate || undefined,
          reminderEnabled,
        });
      } else {
        await addObligation({
          name: name.trim(),
          amount: numericAmount,
          currency,
          billing_cycle: cycle,
          category_id: categoryId,
          nextBillingDate: nextBillingDate || undefined,
          reminderEnabled,
          is_auto_detected: false,
        });
      }
      await onSaved();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Failed to save obligation.';
    } finally {
      saving = false;
    }
  }
</script>

<div class="w-full max-w-full bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-4">
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-2">
      <button
        type="button"
        on:click={onCancel}
        aria-label="Back to Dashboard"
        title="Back to Dashboard"
        class="min-w-[36px] min-h-[36px] p-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <h2 class="text-base font-bold text-slate-900">
        {editingItem ? 'Edit Obligation' : 'Add Obligation'}
      </h2>
    </div>
  </div>

  {#if errorMessage}
    <div class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
      {errorMessage}
    </div>
  {/if}

  <form on:submit={handleSubmit} class="space-y-3.5">
    <div>
      <label for="entry-name" class="block text-xs font-semibold text-slate-700 mb-1">
        Obligation Name
      </label>
      <input
        id="entry-name"
        type="text"
        bind:value={name}
        required
        placeholder="e.g., Netflix, Apartment Rent, Electricity"
        class="w-full min-h-[42px] px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
      />
    </div>

    <div class="grid grid-cols-1 min-[340px]:grid-cols-5 gap-2.5">
      <div class="min-[340px]:col-span-3 min-w-0">
        <label for="entry-amount" class="block text-xs font-semibold text-slate-700 mb-1">
          Amount
        </label>
        <input
          id="entry-amount"
          type="number"
          step="0.01"
          min="0"
          bind:value={amount}
          required
          placeholder="0.00"
          class="w-full min-w-0 min-h-[42px] px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>

      <div class="min-[340px]:col-span-2 min-w-0">
        <label for="entry-currency" class="block text-xs font-semibold text-slate-700 mb-1">
          Currency
        </label>
        <select
          id="entry-currency"
          bind:value={currency}
          class="w-full min-w-0 min-h-[42px] px-2.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        >
          {#each CURRENCIES as curr}
            <option value={curr.code}>{curr.code} ({curr.symbol.trim()})</option>
          {/each}
        </select>
      </div>
    </div>

    <div class="grid grid-cols-1 min-[355px]:grid-cols-2 gap-2.5">
      <div class="min-w-0">
        <label for="entry-cycle" class="block text-xs font-semibold text-slate-700 mb-1">
          Billing Cycle
        </label>
        <select
          id="entry-cycle"
          bind:value={cycle}
          class="w-full min-w-0 min-h-[42px] px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        >
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>

      <div class="min-w-0">
        <div class="flex items-center justify-between gap-1 mb-1">
          <label for="entry-billing-date" class="block text-xs font-semibold text-slate-700 truncate">
            Next Billing Date
          </label>
          {#if !nextBillingDate}
            <button
              type="button"
              on:click={prefillNextCycleDate}
              class="shrink-0 px-1.5 py-0.5 rounded text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
            >
              +1 cycle
            </button>
          {:else}
            <button
              type="button"
              on:click={() => (nextBillingDate = '')}
              class="shrink-0 px-1.5 py-0.5 rounded text-[11px] font-medium text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              Clear
            </button>
          {/if}
        </div>
        <input
          id="entry-billing-date"
          type="date"
          bind:value={nextBillingDate}
          class="w-full min-w-0 min-h-[42px] px-2.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>
    </div>

    <!-- Local Renewal Reminder Toggle -->
    <div class="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200/80">
      <div class="min-w-0">
        <p class="text-xs font-semibold text-slate-800">Renewal Reminder</p>
        <p class="text-[11px] text-slate-500">
          {nextBillingDate
            ? 'Notify locally before next billing date'
            : 'Set a billing date above to receive reminders'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={reminderEnabled}
        aria-label="Toggle renewal reminder for this obligation"
        on:click={() => (reminderEnabled = !reminderEnabled)}
        class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 {reminderEnabled
          ? 'bg-indigo-600'
          : 'bg-slate-300'}"
      >
        <span
          class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 {reminderEnabled
            ? 'translate-x-5'
            : 'translate-x-0'}"
        ></span>
      </button>
    </div>

    <div>
      <div class="flex items-center justify-between gap-2 mb-1">
        <label for="entry-category" class="block text-xs font-semibold text-slate-700">
          Category
        </label>
        <button
          type="button"
          on:click={() => (showNewCategory = !showNewCategory)}
          class="px-1.5 py-0.5 rounded text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
        >
          {showNewCategory ? 'Cancel' : '+ Custom Category'}
        </button>
      </div>

      <select
        id="entry-category"
        bind:value={categoryId}
        required
        class="w-full min-h-[42px] px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
      >
        {#each categories as cat}
          <option value={cat.id}>{cat.name}</option>
        {/each}
      </select>

      {#if showNewCategory}
        <div class="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div class="flex items-center gap-2">
            <input
              type="text"
              bind:value={newCategoryName}
              placeholder="New category name (e.g., Gym)"
              aria-label="New category name"
              class="flex-1 min-w-0 min-h-[38px] px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              on:click={handleCreateCategory}
              class="shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
            >
              Add
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="text-[11px] text-slate-500">Badge color:</span>
            {#each COLOR_CHOICES as choice}
              <button
                type="button"
                aria-label="Select {choice.label} color"
                on:click={() => (newCategoryColor = choice.value)}
                class="w-6 h-6 rounded-full {choice.dotClass} {newCategoryColor === choice.value
                  ? 'ring-2 ring-offset-2 ring-slate-900'
                  : 'opacity-75 hover:opacity-100'}"
              ></button>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <div class="pt-2 flex items-center gap-2.5">
      <button
        type="button"
        on:click={onCancel}
        class="w-1/3 min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={saving}
        class="w-2/3 min-h-[44px] py-2.5 px-4 rounded-xl shadow-sm text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 transition-colors"
      >
        {saving ? 'Saving...' : editingItem ? 'Update Obligation' : 'Save Obligation'}
      </button>
    </div>
  </form>
</div>
