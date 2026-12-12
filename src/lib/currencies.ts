export type BillingCycle = 'weekly' | 'monthly' | 'yearly';

export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AZN', symbol: '₼', name: 'Azerbaijani Manat' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'PLN', symbol: 'zł', name: 'Polish Złoty' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
];

const SYMBOL_BY_CODE = new Map<string, string>(
  CURRENCIES.map((c) => [c.code.toUpperCase(), c.symbol])
);

export const VALID_CYCLES: readonly BillingCycle[] = ['weekly', 'monthly', 'yearly'];

export function normalizeCycle(value: unknown): BillingCycle {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'weekly' || lower === 'week' || lower === 'wk') return 'weekly';
    if (lower === 'yearly' || lower === 'year' || lower === 'yr' || lower === 'annual' || lower === 'annually') {
      return 'yearly';
    }
    if (lower === 'monthly' || lower === 'month' || lower === 'mo') return 'monthly';
  }
  return 'monthly';
}

export function getCurrencySymbol(code: string = 'USD'): string {
  const normalized = (code || 'USD').toUpperCase();
  return SYMBOL_BY_CODE.get(normalized) ?? `${normalized} `;
}

export function formatCurrency(amount: number, code: string = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const upper = (code || 'USD').toUpperCase();
  const symbol = getCurrencySymbol(upper);
  const decimals = upper === 'JPY' && Number.isInteger(safeAmount) ? 0 : 2;
  const formatted = safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (upper === 'PLN') {
    return `${formatted} zł`;
  }
  return `${symbol}${formatted}`;
}

export function toMonthlyAmount(amount: number, cycle: BillingCycle): number {
  if (!Number.isFinite(amount)) return 0;
  switch (cycle) {
    case 'weekly':
      return amount * (52 / 12);
    case 'yearly':
      return amount / 12;
    case 'monthly':
    default:
      return amount;
  }
}

export function cycleShortLabel(cycle: BillingCycle): string {
  switch (cycle) {
    case 'weekly':
      return '/wk';
    case 'yearly':
      return '/yr';
    case 'monthly':
    default:
      return '/mo';
  }
}
