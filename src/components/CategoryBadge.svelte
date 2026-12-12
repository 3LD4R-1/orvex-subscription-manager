<script lang="ts">
  import type { Category, CategoryColor } from '../lib/storage';

  export let category: Category | undefined;
  export let mode: 'avatar' | 'pill' = 'pill';

  const THEMES: Record<CategoryColor, { bg: string; text: string; ring: string; dot: string }> = {
    indigo: {
      bg: 'bg-indigo-50',
      text: 'text-indigo-700',
      ring: 'ring-indigo-200/80',
      dot: 'bg-indigo-500',
    },
    emerald: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      ring: 'ring-emerald-200/80',
      dot: 'bg-emerald-500',
    },
    amber: {
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      ring: 'ring-amber-200/80',
      dot: 'bg-amber-500',
    },
    rose: {
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      ring: 'ring-rose-200/80',
      dot: 'bg-rose-500',
    },
    cyan: {
      bg: 'bg-cyan-50',
      text: 'text-cyan-700',
      ring: 'ring-cyan-200/80',
      dot: 'bg-cyan-500',
    },
    violet: {
      bg: 'bg-violet-50',
      text: 'text-violet-700',
      ring: 'ring-violet-200/80',
      dot: 'bg-violet-500',
    },
    slate: {
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      ring: 'ring-slate-200/80',
      dot: 'bg-slate-500',
    },
  };

  $: colorKey = (category?.color && THEMES[category.color] ? category.color : 'slate') as CategoryColor;
  $: theme = THEMES[colorKey];
  $: catId = category?.id ?? '';
  $: catName = category?.name ?? 'Uncategorized';
</script>

{#if mode === 'avatar'}
  <div
    class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ring-1 ring-inset {theme.bg} {theme.text} {theme.ring}"
    aria-hidden="true"
  >
    {#if catId === 'cat_subscriptions'}
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
        <path d="M16 16h5v5" />
      </svg>
    {:else if catId === 'cat_rent'}
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" />
        <path d="M9 21v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6" />
      </svg>
    {:else if catId === 'cat_utilities'}
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
      </svg>
    {:else if catId === 'cat_ious'}
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 3h5v5" />
        <path d="M8 21H3v-5" />
        <path d="M21 3l-7 7" />
        <path d="M3 21l7-7" />
      </svg>
    {:else}
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
        <path d="M7 7h.01" />
      </svg>
    {/if}
  </div>
{:else}
  <span
    class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ring-1 ring-inset {theme.bg} {theme.text} {theme.ring}"
  >
    <span class="w-1.5 h-1.5 rounded-full {theme.dot}"></span>
    {catName}
  </span>
{/if}
