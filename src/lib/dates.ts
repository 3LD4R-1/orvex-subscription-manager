import type { BillingCycle } from './currencies';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayYMD(): string {
  return formatLocalYMD(new Date());
}

export function parseYMDParts(ymd: string): { year: number; month: number; day: number } | null {
  if (typeof ymd !== 'string') return null;
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isValidYMD(value?: string | null): value is string {
  return Boolean(value && parseYMDParts(value));
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function addCycleToYMD(baseYMD: string, cycle: BillingCycle): string {
  const parts = parseYMDParts(baseYMD);
  if (!parts) return baseYMD;

  const { year, month, day } = parts;

  if (cycle === 'weekly') {
    const next = new Date(year, month - 1, day + 7);
    return formatLocalYMD(next);
  }

  if (cycle === 'yearly') {
    const targetYear = year + 1;
    const targetMonth0 = month - 1;
    const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth0));
    return formatLocalYMD(new Date(targetYear, targetMonth0, clampedDay));
  }

  // Default: monthly
  const totalMonths = (month - 1) + 1;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth0 = totalMonths % 12;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth0));
  return formatLocalYMD(new Date(targetYear, targetMonth0, clampedDay));
}

export function computeInitialNextBillingDate(
  cycle: BillingCycle,
  fromYMD: string = getTodayYMD()
): string {
  return addCycleToYMD(fromYMD, cycle);
}

export function rollForwardBillingDate(
  nextBillingDate: string,
  cycle: BillingCycle,
  todayYMD: string = getTodayYMD()
): { date: string; rolled: boolean } {
  if (!isValidYMD(nextBillingDate)) {
    return { date: nextBillingDate, rolled: false };
  }

  let cursor = nextBillingDate;
  let rolled = false;
  let guard = 0;

  while (cursor < todayYMD && guard < 1000) {
    cursor = addCycleToYMD(cursor, cycle);
    rolled = true;
    guard++;
  }

  return { date: cursor, rolled };
}

export function daysUntilYMD(targetYMD: string, todayYMD: string = getTodayYMD()): number {
  const target = parseYMDParts(targetYMD);
  const today = parseYMDParts(todayYMD);
  if (!target || !today) return Number.POSITIVE_INFINITY;

  const utcTarget = Date.UTC(target.year, target.month - 1, target.day);
  const utcToday = Date.UTC(today.year, today.month - 1, today.day);
  return Math.round((utcTarget - utcToday) / 86_400_000);
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatShortDate(ymd: string, todayYMD: string = getTodayYMD()): string {
  const parts = parseYMDParts(ymd);
  if (!parts) return ymd;
  const todayParts = parseYMDParts(todayYMD);
  const monthName = SHORT_MONTHS[parts.month - 1] ?? '';
  if (todayParts && parts.year === todayParts.year) {
    return `${monthName} ${parts.day}`;
  }
  return `${monthName} ${parts.day}, ${parts.year}`;
}

export interface CountdownBadge {
  days: number;
  label: string;
  urgency: 'urgent' | 'soon' | 'normal';
}

export function getCountdownBadge(ymd: string, todayYMD: string = getTodayYMD()): CountdownBadge | null {
  if (!isValidYMD(ymd)) return null;
  const days = daysUntilYMD(ymd, todayYMD);
  if (!Number.isFinite(days)) return null;

  if (days < 0) {
    return { days, label: 'Past due', urgency: 'urgent' };
  }
  if (days === 0) {
    return { days, label: 'Due today', urgency: 'urgent' };
  }
  if (days <= 3) {
    return { days, label: `Due in ${days}d`, urgency: 'urgent' };
  }
  if (days <= 7) {
    return { days, label: `Due in ${days}d`, urgency: 'soon' };
  }
  return { days, label: `Due in ${days}d`, urgency: 'normal' };
}
