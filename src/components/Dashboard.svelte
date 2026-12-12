<script lang="ts">
  import CategoryBadge from './CategoryBadge.svelte';
  import { formatCurrency, toMonthlyAmount, cycleShortLabel } from '../lib/currencies';
  import { formatShortDate, getCountdownBadge } from '../lib/dates';
  import {
    deleteObligation,
    type Category,
    type Obligation,
    type OrvexSettings,
  } from '../lib/storage';

  export let obligations: Obligation[] = [];
  export let categories: Category[] = [];
  export let settings: OrvexSettings;
  export let onAdd: () => void;
  export let onEdit: (item: Obligation) => void;
  export let onRefresh: () => Promise<void> | void;

  type SortMode = 'due_asc' | 'cost_desc' | 'cost_asc' | 'name_asc';

  let searchQuery = '';
  let activeCategoryId = 'all';
  let sortBy: SortMode = 'due_asc';
  let activeSummaryCurrency = '';

  $: categoryMap = new Map<string, Category>(categories.map((c) => [c.id, c]));

  // Compute monthly spend grouped by currency
  $: monthlyByCurrency = (() => {
    const totals = new Map<string, number>();
    for (const item of obligations) {
      const code = (item.currency || settings.defaultCurrency || 'USD').toUpperCase();
      const monthly = toMonthlyAmount(item.amount, item.billing_cycle);
      totals.set(code, (totals.get(code) ?? 0) + monthly);
    }
    return totals;
  })();

  $: availableCurrencies = Array.from(monthlyByCurrency.keys());

  $: primaryCurrency = (() => {
    if (activeSummaryCurrency && monthlyByCurrency.has(activeSummaryCurrency)) {
      return activeSummaryCurrency;
    }
    const def = (settings.defaultCurrency || 'USD').toUpperCase();
    if (monthlyByCurrency.has(def)) return def;
    if (availableCurrencies.length > 0) return availableCurrencies[0];
    return def;
  })();

  $: primaryMonthlyTotal = monthlyByCurrency.get(primaryCurrency) ?? 0;
  $: primaryYearlyProjection = primaryMonthlyTotal * 12;

  $: secondaryCurrencyTotals = availableCurrencies
    .filter((c) => c !== primaryCurrency)
    .map((code) => ({ code, amount: monthlyByCurrency.get(code) ?? 0 }));

  $: normalizedQuery = searchQuery.trim().toLowerCase();

  $: filteredAndSorted = (() => {
    const filtered = obligations.filter((item) => {
      if (activeCategoryId !== 'all' && item.category_id !== activeCategoryId) {
        return false;
      }
      if (normalizedQuery) {
        const catName = categoryMap.get(item.category_id)?.name?.toLowerCase() ?? '';
        const nameMatches = item.name.toLowerCase().includes(normalizedQuery);
        const catMatches = catName.includes(normalizedQuery);
        const currMatches = item.currency.toLowerCase().includes(normalizedQuery);
        return nameMatches || catMatches || currMatches;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      }
      if (sortBy === 'cost_desc') {
        return (
          toMonthlyAmount(b.amount, b.billing_cycle) -
          toMonthlyAmount(a.amount, a.billing_cycle)
        );
      }
      if (sortBy === 'cost_asc') {
        return (
          toMonthlyAmount(a.amount, a.billing_cycle) -
          toMonthlyAmount(b.amount, b.billing_cycle)
        );
      }
      // Default: Next Due Date (soonest first; items without a billing date placed at bottom)
      const dateA = a.nextBillingDate || '';
      const dateB = b.nextBillingDate || '';
      if (dateA && dateB) {
        if (dateA !== dateB) return dateA.localeCompare(dateB);
      } else if (dateA && !dateB) {
        return -1;
      } else if (!dateA && dateB) {
        return 1;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return sorted;
  })();

  function countdownClasses(urgency: 'urgent' | 'soon' | 'normal'): string {
    if (urgency === 'urgent') {
      return 'bg-rose-50 text-rose-700 ring-rose-200/90';
    }
    if (urgency === 'soon') {
      return 'bg-amber-50 text-amber-700 ring-amber-200/90';
    }
    return 'bg-slate-100 text-slate-600 ring-slate-200/90';
  }

  async function handleDelete(item: Obligation) {
    await deleteObligation(item.id);
    await onRefresh();
  }
</script>

<div class="w-full max-w-full space-y-3.5">
  <!-- Prominent Total Monthly Spend Summary Card -->
  <section
    class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-4 shadow-md ring-1 ring-white/10"
  >
    <div
      class="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-indigo-500/20 blur-2xl"
      aria-hidden="true"
    ></div>
    <div
      class="pointer-events-none absolute -bottom-10 -left-10 w-28 h-28 rounded-full bg-cyan-400/15 blur-2xl"
      aria-hidden="true"
    ></div>

    <div class="relative flex items-start justify-between gap-2.5">
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-widest text-indigo-200/80">
          Total Monthly Spend
        </p>
        <div class="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span class="text-2xl sm:text-3xl font-extrabold tracking-tight text-white break-all">
            {formatCurrency(primaryMonthlyTotal, primaryCurrency)}
          </span>
          <span class="text-xs font-medium text-indigo-200/75">/ month</span>
        </div>
      </div>

      <button
        type="button"
        on:click={onAdd}
        class="shrink-0 min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 active:bg-indigo-600 text-white shadow-sm shadow-indigo-950/50 transition-colors"
      >
        <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        <span>Add Entry</span>
      </button>
    </div>

    <div class="relative mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100/80">
      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span>
          <strong class="font-semibold text-white">{obligations.length}</strong>
          {obligations.length === 1 ? 'obligation' : 'obligations'}
        </span>
        <span class="text-white/30">&bull;</span>
        <span>
          ~{formatCurrency(primaryYearlyProjection, primaryCurrency)}/yr
        </span>
      </div>

      {#if secondaryCurrencyTotals.length > 0}
        <div class="flex flex-wrap items-center gap-1.5">
          {#each availableCurrencies as code}
            <button
              type="button"
              on:click={() => (activeSummaryCurrency = code)}
              class="min-h-[28px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors {code === primaryCurrency
                ? 'bg-white/20 text-white'
                : 'bg-white/5 text-indigo-200 hover:bg-white/15'}"
              title="Switch summary currency to {code}"
            >
              {code}: {formatCurrency(monthlyByCurrency.get(code) ?? 0, code)}/mo
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </section>

  <!-- Search + Sort Toolbar & Category Filter Pills -->
  {#if obligations.length > 0}
    <div class="space-y-2.5">
      <div class="flex items-center gap-2">
        <div class="relative flex-1 min-w-0">
          <svg
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            bind:value={searchQuery}
            placeholder="Search..."
            aria-label="Search obligations"
            class="w-full min-w-0 min-h-[40px] pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <select
          bind:value={sortBy}
          aria-label="Sort obligations"
          title="Sort obligations"
          class="shrink-0 max-w-[48%] min-h-[40px] px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="due_asc">Next Due Date</option>
          <option value="cost_desc">Cost: High to Low</option>
          <option value="cost_asc">Cost: Low to High</option>
          <option value="name_asc">Name: A–Z</option>
        </select>
      </div>

      <!-- Category Filter Pills (All, Subscriptions, Rent, Utility Bills, IOUs, + custom) -->
      <div class="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5">
        <button
          type="button"
          on:click={() => (activeCategoryId = 'all')}
          class="shrink-0 min-h-[34px] px-3 py-1.5 rounded-full text-xs font-semibold transition-colors {activeCategoryId === 'all'
            ? 'bg-slate-900 text-white'
            : 'bg-white text-slate-600 hover:bg-slate-100 ring-1 ring-inset ring-slate-200'}"
        >
          All
        </button>
        {#each categories as cat (cat.id)}
          <button
            type="button"
            on:click={() => (activeCategoryId = cat.id)}
            class="shrink-0 min-h-[34px] px-3 py-1.5 rounded-full text-xs font-semibold transition-colors {activeCategoryId === cat.id
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 ring-1 ring-inset ring-slate-200'}"
          >
            {cat.name}
          </button>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Obligation List or Empty State -->
  {#if obligations.length === 0}
    <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-6 sm:p-7 text-center space-y-3">
      <div class="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center ring-1 ring-indigo-100">
        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      </div>
      <div>
        <h3 class="text-sm font-semibold text-slate-900">No recurring obligations yet</h3>
        <p class="text-xs text-slate-500 mt-1 max-w-[260px] mx-auto">
          Orvex automatically detects subscriptions at checkout, or you can log rent, utility bills, and IOUs manually.
        </p>
      </div>
      <button
        type="button"
        on:click={onAdd}
        class="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors"
      >
        + Log Your First Obligation
      </button>
    </div>
  {:else if filteredAndSorted.length === 0}
    <div class="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-2">
      <p class="text-xs font-medium text-slate-600">No matching obligations found.</p>
      <button
        type="button"
        on:click={() => {
          searchQuery = '';
          activeCategoryId = 'all';
        }}
        class="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
      >
        Reset filters
      </button>
    </div>
  {:else}
    <ul class="space-y-2.5">
      {#each filteredAndSorted as item (item.id)}
        {@const category = categoryMap.get(item.category_id)}
        {@const countdown = item.nextBillingDate ? getCountdownBadge(item.nextBillingDate) : null}
        <li
          class="group bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-200 shadow-sm px-3 sm:px-3.5 py-3 transition-all"
        >
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <CategoryBadge {category} mode="avatar" />

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 min-w-0">
                  <h3 class="text-sm font-semibold text-slate-900 truncate" title={item.name}>
                    {item.name}
                  </h3>
                  {#if item.is_auto_detected}
                    <span
                      class="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200/80"
                      title="Automatically detected on checkout"
                    >
                      Auto
                    </span>
                  {/if}
                </div>

                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  <CategoryBadge {category} mode="pill" />
                  <span class="text-[11px] font-medium text-slate-500 capitalize">
                    {item.billing_cycle}
                  </span>
                </div>

                {#if item.nextBillingDate}
                  <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span class="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <svg class="w-3 h-3 text-slate-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                        <line x1="16" x2="16" y1="2" y2="6" />
                        <line x1="8" x2="8" y1="2" y2="6" />
                        <line x1="3" x2="21" y1="10" y2="10" />
                      </svg>
                      Next: {formatShortDate(item.nextBillingDate)}
                    </span>

                    {#if countdown}
                      <span
                        class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold ring-1 ring-inset {countdownClasses(countdown.urgency)}"
                      >
                        {countdown.label}
                      </span>
                    {/if}
                  </div>
                {/if}
              </div>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div class="text-right">
                <span class="block text-sm font-bold text-slate-900">
                  {formatCurrency(item.amount, item.currency)}<span class="text-[11px] font-normal text-slate-400">{cycleShortLabel(item.billing_cycle)}</span>
                </span>
                {#if item.billing_cycle !== 'monthly'}
                  <span class="block text-[10px] text-slate-400">
                    {formatCurrency(toMonthlyAmount(item.amount, item.billing_cycle), item.currency)}/mo
                  </span>
                {/if}
              </div>

              <!-- Touch-friendly Edit & Delete Action Buttons -->
              <div class="flex items-center gap-0.5 pl-1 border-l border-slate-100">
                <button
                  type="button"
                  on:click={() => onEdit(item)}
                  aria-label="Edit {item.name}"
                  title="Edit {item.name}"
                  class="min-w-[36px] min-h-[36px] p-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100 transition-colors"
                >
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                    <path d="m15 5 4 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  on:click={() => handleDelete(item)}
                  aria-label="Delete {item.name}"
                  title="Delete {item.name}"
                  class="min-w-[36px] min-h-[36px] p-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100 transition-colors"
                >
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18" />
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>
