<script lang="ts">
  import { CURRENCIES, type BillingCycle } from '../lib/currencies';
  import { computeInitialNextBillingDate } from '../lib/dates';

  export let detected: {
    name: string;
    amount: number;
    currency: string;
    cycle: BillingCycle;
  };
  export let onConfirm: (finalData: {
    name: string;
    amount: number;
    currency: string;
    cycle: BillingCycle;
    nextBillingDate?: string;
    reminderEnabled: boolean;
  }) => Promise<void> | void;
  export let onDismiss: () => void;

  let name = detected.name;
  let amount = detected.amount;
  let currency = detected.currency || 'USD';
  let cycle: BillingCycle = detected.cycle || 'monthly';
  let nextBillingDate = computeInitialNextBillingDate(cycle);
  let dateTouchedManually = false;
  let reminderEnabled = true;

  let saving = false;
  let saved = false;
  let errorText = '';

  function handleCycleChange() {
    if (!dateTouchedManually) {
      nextBillingDate = computeInitialNextBillingDate(cycle);
    }
  }

  async function handleSave(e: Event) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!name.trim() || !Number.isFinite(numericAmount) || numericAmount < 0) {
      errorText = 'Please enter a valid name and amount.';
      return;
    }
    errorText = '';
    saving = true;
    try {
      await onConfirm({
        name: name.trim(),
        amount: Math.round(numericAmount * 100) / 100,
        currency,
        cycle,
        nextBillingDate: nextBillingDate || undefined,
        reminderEnabled,
      });
      saved = true;
    } catch (err) {
      errorText = err instanceof Error ? err.message : 'Could not save subscription.';
    } finally {
      saving = false;
    }
  }
</script>

<div class="orvex-card" role="dialog" aria-label="Orvex Subscription Detected">
  <!-- Subtle sheet handle visible on mobile bottom-sheet layout (max-width: 640px) -->
  <div class="orvex-sheet-handle" aria-hidden="true"></div>

  {#if saved}
    <div class="orvex-saved">
      <div class="orvex-check-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div>
        <p class="orvex-saved-title">Saved to Orvex</p>
        <p class="orvex-saved-sub">Stored locally in your browser.</p>
      </div>
    </div>
  {:else}
    <div class="orvex-header">
      <div class="orvex-brand">
        <span class="orvex-logo" aria-hidden="true">
          <svg viewBox="0 0 128 128" width="24" height="24" fill="none">
            <rect x="6" y="6" width="116" height="116" rx="28" fill="#4338CA" />
            <path d="M84.5 41.5A30 30 0 1 0 93.2 71" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" />
            <path d="M71 39.5L86.5 41L83.5 56.5" stroke="#A5F3FC" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="64" cy="64" r="7" fill="#5EEAD4" />
          </svg>
        </span>
        <div>
          <h2 class="orvex-title">Recurring Plan Detected</h2>
          <p class="orvex-subtitle">Orvex &bull; 100% Local Tracker</p>
        </div>
      </div>

      <button
        type="button"
        class="orvex-close"
        aria-label="Dismiss notification"
        title="Dismiss"
        on:click={onDismiss}
      >
        &times;
      </button>
    </div>

    {#if errorText}
      <p class="orvex-error">{errorText}</p>
    {/if}

    <form class="orvex-form" on:submit={handleSave}>
      <div class="orvex-field">
        <label for="orvex-name">Service</label>
        <input id="orvex-name" type="text" bind:value={name} required />
      </div>

      <div class="orvex-row">
        <div class="orvex-field">
          <label for="orvex-amount">Amount</label>
          <input id="orvex-amount" type="number" step="0.01" min="0" bind:value={amount} required />
        </div>

        <div class="orvex-field">
          <label for="orvex-currency">Currency</label>
          <select id="orvex-currency" bind:value={currency}>
            {#each CURRENCIES as curr}
              <option value={curr.code}>{curr.code} ({curr.symbol.trim()})</option>
            {/each}
          </select>
        </div>

        <div class="orvex-field">
          <label for="orvex-cycle">Cycle</label>
          <select id="orvex-cycle" bind:value={cycle} on:change={handleCycleChange}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>
      </div>

      <div class="orvex-billing-row">
        <div class="orvex-field orvex-flex-1">
          <label for="orvex-next-date">Next Billing Date</label>
          <input
            id="orvex-next-date"
            type="date"
            bind:value={nextBillingDate}
            on:input={() => (dateTouchedManually = true)}
          />
        </div>

        <label class="orvex-remind-toggle" for="orvex-remind">
          <input id="orvex-remind" type="checkbox" bind:checked={reminderEnabled} />
          <span>Remind me</span>
        </label>
      </div>

      <div class="orvex-actions">
        <button type="button" class="orvex-btn orvex-btn-secondary" on:click={onDismiss}>
          Ignore
        </button>
        <button type="submit" disabled={saving} class="orvex-btn orvex-btn-primary">
          {saving ? 'Saving...' : 'Save to Orvex'}
        </button>
      </div>
    </form>
  {/if}
</div>
