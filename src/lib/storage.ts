import { type BillingCycle, normalizeCycle, CURRENCIES } from './currencies';
import { getTodayYMD, isValidYMD, rollForwardBillingDate } from './dates';

export type CategoryColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'violet' | 'slate';
export type ReminderLeadDays = 0 | 1 | 3 | 7;

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  is_default: boolean;
}

export interface Obligation {
  id: string;
  name: string;
  amount: number;
  currency: string;
  billing_cycle: BillingCycle;
  category_id: string;
  nextBillingDate?: string;
  reminderEnabled: boolean;
  lastRemindedForDate?: string;
  is_auto_detected: boolean;
  source_url?: string;
  created_at: string;
  updated_at?: string;
}

export interface OrvexSettings {
  defaultCurrency: string;
  smartDetectionEnabled: boolean;
  reminderLeadDays: ReminderLeadDays;
}

export interface OrvexExportPayload {
  app: string;
  version: number;
  exportedAt: string;
  categories: Category[];
  obligations: Obligation[];
  settings: OrvexSettings;
}

export const STORAGE_KEYS = {
  OBLIGATIONS: 'orvex_obligations',
  CATEGORIES: 'orvex_categories',
  SETTINGS: 'orvex_settings',
} as const;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_subscriptions', name: 'Subscriptions', color: 'indigo', is_default: true },
  { id: 'cat_rent', name: 'Rent', color: 'emerald', is_default: true },
  { id: 'cat_utilities', name: 'Utility Bills', color: 'amber', is_default: true },
  { id: 'cat_ious', name: 'IOUs', color: 'rose', is_default: true },
];

export const DEFAULT_SETTINGS: OrvexSettings = {
  defaultCurrency: 'USD',
  smartDetectionEnabled: true,
  reminderLeadDays: 3,
};

const VALID_COLORS = new Set<CategoryColor>([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'cyan',
  'violet',
  'slate',
]);

const VALID_LEAD_DAYS = new Set<ReminderLeadDays>([0, 1, 3, 7]);
const KNOWN_CURRENCY_CODES = new Set(CURRENCIES.map((c) => c.code));

function normalizeLeadDays(val: unknown): ReminderLeadDays {
  const num = Number(val);
  if (VALID_LEAD_DAYS.has(num as ReminderLeadDays)) {
    return num as ReminderLeadDays;
  }
  return DEFAULT_SETTINGS.reminderLeadDays;
}

function generateId(prefix = 'obl'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Cross-browser WebExtension storage.local wrapper (Chrome MV3 & Firefox MV3),
 * with safe fallback to window.localStorage only during standalone Vite dev preview.
 */
async function storageGet<T = Record<string, unknown>>(keys: string | string[]): Promise<T> {
  const g = globalThis as Record<string, any>;

  if (g.browser?.storage?.local) {
    return (await g.browser.storage.local.get(keys)) as T;
  }

  if (g.chrome?.storage?.local) {
    const maybePromise = g.chrome.storage.local.get(keys);
    if (maybePromise && typeof maybePromise.then === 'function') {
      return (await maybePromise) as T;
    }
    return await new Promise<T>((resolve, reject) => {
      g.chrome.storage.local.get(keys, (items: T) => {
        const err = g.chrome?.runtime?.lastError;
        if (err) reject(new Error(err.message));
        else resolve((items ?? {}) as T);
      });
    });
  }

  const keyList = Array.isArray(keys) ? keys : [keys];
  const out: Record<string, unknown> = {};
  for (const key of keyList) {
    const raw = g.localStorage?.getItem(key);
    if (raw !== null && raw !== undefined) {
      try {
        out[key] = JSON.parse(raw);
      } catch {
        // Ignore malformed local preview entry
      }
    }
  }
  return out as T;
}

async function storageSet(items: Record<string, unknown>): Promise<void> {
  const g = globalThis as Record<string, any>;

  if (g.browser?.storage?.local) {
    await g.browser.storage.local.set(items);
    return;
  }

  if (g.chrome?.storage?.local) {
    const maybePromise = g.chrome.storage.local.set(items);
    if (maybePromise && typeof maybePromise.then === 'function') {
      await maybePromise;
      return;
    }
    await new Promise<void>((resolve, reject) => {
      g.chrome.storage.local.set(items, () => {
        const err = g.chrome?.runtime?.lastError;
        if (err) reject(new Error(err.message));
        else resolve();
      });
    });
    return;
  }

  for (const [key, value] of Object.entries(items)) {
    g.localStorage?.setItem(key, JSON.stringify(value));
  }
  g.dispatchEvent?.(new CustomEvent('orvex-local-storage-change'));
}

export function subscribeStorageChanges(listener: () => void): () => void {
  const g = globalThis as Record<string, any>;
  const storageEvents = g.browser?.storage?.onChanged ?? g.chrome?.storage?.onChanged;

  if (storageEvents?.addListener) {
    const handler = (_changes: Record<string, unknown>, areaName?: string) => {
      if (!areaName || areaName === 'local') {
        listener();
      }
    };
    storageEvents.addListener(handler);
    return () => {
      storageEvents.removeListener?.(handler);
    };
  }

  const fallbackHandler = () => listener();
  g.addEventListener?.('orvex-local-storage-change', fallbackHandler);
  return () => {
    g.removeEventListener?.('orvex-local-storage-change', fallbackHandler);
  };
}

function normalizeStoredObligation(raw: Record<string, any>, todayYMD: string): {
  item: Obligation;
  mutated: boolean;
} {
  let mutated = false;
  const cycle = normalizeCycle(raw.billing_cycle);

  // Support both nextBillingDate and legacy next_due_date
  let nextDate: string | undefined =
    typeof raw.nextBillingDate === 'string' && isValidYMD(raw.nextBillingDate)
      ? raw.nextBillingDate
      : typeof raw.next_due_date === 'string' && isValidYMD(raw.next_due_date)
        ? raw.next_due_date
        : undefined;

  if ('next_due_date' in raw) {
    mutated = true;
  }

  if (nextDate && nextDate < todayYMD) {
    const rolled = rollForwardBillingDate(nextDate, cycle, todayYMD);
    if (rolled.rolled) {
      nextDate = rolled.date;
      mutated = true;
    }
  }

  const reminderEnabled =
    typeof raw.reminderEnabled === 'boolean' ? raw.reminderEnabled : true;
  if (typeof raw.reminderEnabled !== 'boolean') {
    mutated = true;
  }

  const item: Obligation = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId('obl'),
    name: typeof raw.name === 'string' ? raw.name : 'Subscription',
    amount: Number.isFinite(Number(raw.amount)) ? Math.round(Number(raw.amount) * 100) / 100 : 0,
    currency: typeof raw.currency === 'string' && raw.currency ? raw.currency.toUpperCase() : 'USD',
    billing_cycle: cycle,
    category_id: typeof raw.category_id === 'string' && raw.category_id ? raw.category_id : 'cat_subscriptions',
    nextBillingDate: nextDate,
    reminderEnabled,
    lastRemindedForDate:
      typeof raw.lastRemindedForDate === 'string' && isValidYMD(raw.lastRemindedForDate)
        ? raw.lastRemindedForDate
        : undefined,
    is_auto_detected: Boolean(raw.is_auto_detected),
    source_url: typeof raw.source_url === 'string' && raw.source_url ? raw.source_url : undefined,
    created_at:
      typeof raw.created_at === 'string' && raw.created_at
        ? raw.created_at
        : new Date().toISOString(),
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };

  return { item, mutated };
}

export async function ensureStorageDefaults(): Promise<{
  categories: Category[];
  obligations: Obligation[];
  settings: OrvexSettings;
}> {
  const raw = await storageGet<Record<string, unknown>>([
    STORAGE_KEYS.CATEGORIES,
    STORAGE_KEYS.OBLIGATIONS,
    STORAGE_KEYS.SETTINGS,
  ]);

  const toPersist: Record<string, unknown> = {};

  // Categories initialization & default label alignment
  let categories = Array.isArray(raw[STORAGE_KEYS.CATEGORIES])
    ? (raw[STORAGE_KEYS.CATEGORIES] as Category[])
    : [];

  if (categories.length === 0) {
    categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    toPersist[STORAGE_KEYS.CATEGORIES] = categories;
  } else {
    let categoriesUpdated = false;
    categories = categories.map((cat) => {
      if (cat.is_default && cat.id === 'cat_utilities' && cat.name === 'Utilities') {
        categoriesUpdated = true;
        return { ...cat, name: 'Utility Bills' };
      }
      if (cat.is_default && cat.id === 'cat_ious' && cat.name === 'Borrowed / IOUs') {
        categoriesUpdated = true;
        return { ...cat, name: 'IOUs' };
      }
      return cat;
    });
    if (categoriesUpdated) {
      toPersist[STORAGE_KEYS.CATEGORIES] = categories;
    }
  }

  // Obligations normalization & automatic past-due rollover
  const todayYMD = getTodayYMD();
  const rawObligations = Array.isArray(raw[STORAGE_KEYS.OBLIGATIONS])
    ? (raw[STORAGE_KEYS.OBLIGATIONS] as Record<string, any>[])
    : [];

  let obligationsMutated = !Array.isArray(raw[STORAGE_KEYS.OBLIGATIONS]);
  const obligations: Obligation[] = rawObligations.map((entry) => {
    const { item, mutated } = normalizeStoredObligation(entry, todayYMD);
    if (mutated) obligationsMutated = true;
    return item;
  });

  if (obligationsMutated) {
    toPersist[STORAGE_KEYS.OBLIGATIONS] = obligations;
  }

  // Settings initialization
  const rawSettings =
    raw[STORAGE_KEYS.SETTINGS] && typeof raw[STORAGE_KEYS.SETTINGS] === 'object'
      ? (raw[STORAGE_KEYS.SETTINGS] as Partial<OrvexSettings>)
      : {};

  const settings: OrvexSettings = {
    defaultCurrency:
      typeof rawSettings.defaultCurrency === 'string' && rawSettings.defaultCurrency
        ? rawSettings.defaultCurrency.toUpperCase()
        : DEFAULT_SETTINGS.defaultCurrency,
    smartDetectionEnabled:
      typeof rawSettings.smartDetectionEnabled === 'boolean'
        ? rawSettings.smartDetectionEnabled
        : DEFAULT_SETTINGS.smartDetectionEnabled,
    reminderLeadDays: normalizeLeadDays(rawSettings.reminderLeadDays),
  };

  if (
    !raw[STORAGE_KEYS.SETTINGS] ||
    typeof (rawSettings as Record<string, unknown>).reminderLeadDays !== 'number'
  ) {
    toPersist[STORAGE_KEYS.SETTINGS] = settings;
  }

  if (Object.keys(toPersist).length > 0) {
    await storageSet(toPersist);
  }

  return { categories, obligations, settings };
}

export async function saveObligationsList(obligations: Obligation[]): Promise<void> {
  await storageSet({ [STORAGE_KEYS.OBLIGATIONS]: obligations });
}

export async function getCategories(): Promise<Category[]> {
  const { categories } = await ensureStorageDefaults();
  return categories;
}

export async function addCategory(
  name: string,
  color: CategoryColor = 'violet'
): Promise<Category> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Category name cannot be empty.');
  }
  const categories = await getCategories();
  const existing = categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;

  const newCategory: Category = {
    id: generateId('cat'),
    name: trimmed,
    color: VALID_COLORS.has(color) ? color : 'violet',
    is_default: false,
  };

  const updated = [...categories, newCategory];
  await storageSet({ [STORAGE_KEYS.CATEGORIES]: updated });
  return newCategory;
}

export async function getObligations(): Promise<Obligation[]> {
  const { obligations } = await ensureStorageDefaults();
  return [...obligations].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export interface ObligationInput {
  name: string;
  amount: number;
  currency: string;
  billing_cycle: BillingCycle;
  category_id?: string;
  nextBillingDate?: string;
  reminderEnabled?: boolean;
  is_auto_detected?: boolean;
  source_url?: string;
}

export async function addObligation(input: ObligationInput): Promise<Obligation> {
  const { obligations, categories } = await ensureStorageDefaults();
  const fallbackCategoryId = categories[0]?.id ?? 'cat_subscriptions';
  const categoryExists = categories.some((c) => c.id === input.category_id);
  const cycle = normalizeCycle(input.billing_cycle);

  let nextBillingDate =
    input.nextBillingDate && isValidYMD(input.nextBillingDate)
      ? input.nextBillingDate
      : undefined;

  if (nextBillingDate) {
    nextBillingDate = rollForwardBillingDate(nextBillingDate, cycle).date;
  }

  const now = new Date().toISOString();
  const entry: Obligation = {
    id: generateId('obl'),
    name: input.name.trim(),
    amount: Math.round(Number(input.amount) * 100) / 100,
    currency: (input.currency || 'USD').toUpperCase(),
    billing_cycle: cycle,
    category_id: categoryExists && input.category_id ? input.category_id : fallbackCategoryId,
    nextBillingDate,
    reminderEnabled: input.reminderEnabled !== undefined ? Boolean(input.reminderEnabled) : true,
    is_auto_detected: Boolean(input.is_auto_detected),
    source_url: input.source_url || undefined,
    created_at: now,
    updated_at: now,
  };

  const updated = [entry, ...obligations];
  await storageSet({ [STORAGE_KEYS.OBLIGATIONS]: updated });
  return entry;
}

export async function updateObligation(
  id: string,
  updates: Partial<ObligationInput>
): Promise<Obligation | null> {
  const { obligations, categories } = await ensureStorageDefaults();
  const idx = obligations.findIndex((o) => o.id === id);
  if (idx === -1) return null;

  const current = obligations[idx];
  const validCategoryId =
    updates.category_id && categories.some((c) => c.id === updates.category_id)
      ? updates.category_id
      : current.category_id;

  const nextCycle =
    updates.billing_cycle !== undefined
      ? normalizeCycle(updates.billing_cycle)
      : current.billing_cycle;

  let nextBillingDate = current.nextBillingDate;
  if ('nextBillingDate' in updates) {
    nextBillingDate =
      updates.nextBillingDate && isValidYMD(updates.nextBillingDate)
        ? rollForwardBillingDate(updates.nextBillingDate, nextCycle).date
        : undefined;
  } else if (nextBillingDate) {
    nextBillingDate = rollForwardBillingDate(nextBillingDate, nextCycle).date;
  }

  const dateChanged = nextBillingDate !== current.nextBillingDate;

  const updatedItem: Obligation = {
    ...current,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    amount:
      updates.amount !== undefined
        ? Math.round(Number(updates.amount) * 100) / 100
        : current.amount,
    currency:
      updates.currency !== undefined
        ? updates.currency.trim().toUpperCase() || current.currency
        : current.currency,
    billing_cycle: nextCycle,
    category_id: validCategoryId,
    nextBillingDate,
    reminderEnabled:
      updates.reminderEnabled !== undefined
        ? Boolean(updates.reminderEnabled)
        : current.reminderEnabled,
    lastRemindedForDate: dateChanged ? undefined : current.lastRemindedForDate,
    updated_at: new Date().toISOString(),
  };

  const nextList = [...obligations];
  nextList[idx] = updatedItem;
  await storageSet({ [STORAGE_KEYS.OBLIGATIONS]: nextList });
  return updatedItem;
}

export async function deleteObligation(id: string): Promise<void> {
  const { obligations } = await ensureStorageDefaults();
  const filtered = obligations.filter((o) => o.id !== id);
  await storageSet({ [STORAGE_KEYS.OBLIGATIONS]: filtered });
}

export async function getSettings(): Promise<OrvexSettings> {
  const { settings } = await ensureStorageDefaults();
  return settings;
}

export async function updateSettings(updates: Partial<OrvexSettings>): Promise<OrvexSettings> {
  const current = await getSettings();
  const next: OrvexSettings = {
    defaultCurrency:
      updates.defaultCurrency !== undefined
        ? updates.defaultCurrency.toUpperCase()
        : current.defaultCurrency,
    smartDetectionEnabled:
      updates.smartDetectionEnabled !== undefined
        ? Boolean(updates.smartDetectionEnabled)
        : current.smartDetectionEnabled,
    reminderLeadDays:
      updates.reminderLeadDays !== undefined
        ? normalizeLeadDays(updates.reminderLeadDays)
        : current.reminderLeadDays,
  };
  await storageSet({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function exportAllData(): Promise<OrvexExportPayload> {
  const { categories, obligations, settings } = await ensureStorageDefaults();
  return {
    app: 'Orvex - Subscription Manager',
    version: 1,
    exportedAt: new Date().toISOString(),
    categories,
    obligations,
    settings,
  };
}

export async function importAllData(
  rawJson: string
): Promise<{ obligationsCount: number; categoriesCount: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid Orvex export file.');
  }

  let rawCategories: unknown[] = [];
  let rawObligations: unknown[] = [];
  let rawSettings: Partial<OrvexSettings> = {};

  if (Array.isArray(parsed)) {
    rawObligations = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.obligations)) {
      throw new Error('Missing "obligations" array in imported JSON.');
    }
    rawObligations = obj.obligations;
    if (Array.isArray(obj.categories)) {
      rawCategories = obj.categories;
    }
    if (obj.settings && typeof obj.settings === 'object') {
      rawSettings = obj.settings as Partial<OrvexSettings>;
    }
  } else {
    throw new Error('Unsupported JSON structure.');
  }

  const categoryMap = new Map<string, Category>();
  for (const def of DEFAULT_CATEGORIES) {
    categoryMap.set(def.id, { ...def });
  }

  for (const item of rawCategories) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== 'string' || typeof c.name !== 'string' || !c.name.trim()) continue;
    if (categoryMap.has(c.id) && c.is_default) continue;
    const color =
      typeof c.color === 'string' && VALID_COLORS.has(c.color as CategoryColor)
        ? (c.color as CategoryColor)
        : 'slate';
    categoryMap.set(c.id, {
      id: c.id,
      name: c.name.trim(),
      color,
      is_default: Boolean(c.is_default),
    });
  }

  const finalCategories = Array.from(categoryMap.values());
  const validCategoryIds = new Set(finalCategories.map((c) => c.id));
  const todayYMD = getTodayYMD();

  const sanitizedObligations: Obligation[] = [];
  for (const item of rawObligations) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (typeof o.name !== 'string' || !o.name.trim()) continue;
    const numAmount = Number(o.amount);
    if (!Number.isFinite(numAmount) || numAmount < 0) continue;

    const rawCurr = typeof o.currency === 'string' ? o.currency.trim().toUpperCase() : 'USD';
    const currency = rawCurr.length >= 2 && rawCurr.length <= 5 ? rawCurr : 'USD';
    const catId =
      typeof o.category_id === 'string' && validCategoryIds.has(o.category_id)
        ? o.category_id
        : 'cat_subscriptions';
    const cycle = normalizeCycle(o.billing_cycle);

    const rawDate =
      typeof o.nextBillingDate === 'string'
        ? o.nextBillingDate
        : typeof o.next_due_date === 'string'
          ? o.next_due_date
          : undefined;
    const nextBillingDate =
      rawDate && isValidYMD(rawDate)
        ? rollForwardBillingDate(rawDate, cycle, todayYMD).date
        : undefined;

    sanitizedObligations.push({
      id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : generateId('obl'),
      name: o.name.trim(),
      amount: Math.round(numAmount * 100) / 100,
      currency,
      billing_cycle: cycle,
      category_id: catId,
      nextBillingDate,
      reminderEnabled: typeof o.reminderEnabled === 'boolean' ? o.reminderEnabled : true,
      lastRemindedForDate:
        typeof o.lastRemindedForDate === 'string' && isValidYMD(o.lastRemindedForDate)
          ? o.lastRemindedForDate
          : undefined,
      is_auto_detected: Boolean(o.is_auto_detected),
      source_url: typeof o.source_url === 'string' && o.source_url ? o.source_url : undefined,
      created_at:
        typeof o.created_at === 'string' && !Number.isNaN(Date.parse(o.created_at))
          ? o.created_at
          : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  const currentSettings = await getSettings();
  const nextSettings: OrvexSettings = {
    defaultCurrency:
      typeof rawSettings.defaultCurrency === 'string' &&
      KNOWN_CURRENCY_CODES.has(rawSettings.defaultCurrency.toUpperCase())
        ? rawSettings.defaultCurrency.toUpperCase()
        : currentSettings.defaultCurrency,
    smartDetectionEnabled:
      typeof rawSettings.smartDetectionEnabled === 'boolean'
        ? rawSettings.smartDetectionEnabled
        : currentSettings.smartDetectionEnabled,
    reminderLeadDays:
      rawSettings.reminderLeadDays !== undefined
        ? normalizeLeadDays(rawSettings.reminderLeadDays)
        : currentSettings.reminderLeadDays,
  };

  await storageSet({
    [STORAGE_KEYS.CATEGORIES]: finalCategories,
    [STORAGE_KEYS.OBLIGATIONS]: sanitizedObligations,
    [STORAGE_KEYS.SETTINGS]: nextSettings,
  });

  return {
    obligationsCount: sanitizedObligations.length,
    categoriesCount: finalCategories.length,
  };
}

export async function clearAllData(): Promise<void> {
  await storageSet({
    [STORAGE_KEYS.CATEGORIES]: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    [STORAGE_KEYS.OBLIGATIONS]: [],
    [STORAGE_KEYS.SETTINGS]: { ...DEFAULT_SETTINGS },
  });
}
