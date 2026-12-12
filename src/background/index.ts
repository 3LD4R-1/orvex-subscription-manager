import {
  ensureStorageDefaults,
  addObligation,
  saveObligationsList,
  STORAGE_KEYS,
  type ObligationInput,
} from '../lib/storage';
import { formatCurrency } from '../lib/currencies';
import { daysUntilYMD, getTodayYMD, isValidYMD, rollForwardBillingDate } from '../lib/dates';

const RENEWAL_ALARM_NAME = 'orvex-renewal-check';
const ALARM_PERIOD_MINUTES = 720; // Every 12 hours

// Cross-browser WebExtension namespace (compatible with both Chrome MV3 and Firefox MV3
// without relying on service-worker-only globals).
const ext: Record<string, any> =
  (globalThis as Record<string, any>).browser ??
  (typeof chrome !== 'undefined' ? (chrome as unknown as Record<string, any>) : {});

function scheduleRenewalAlarm(): void {
  try {
    ext.alarms?.create?.(RENEWAL_ALARM_NAME, {
      periodInMinutes: ALARM_PERIOD_MINUTES,
    });
  } catch (err) {
    console.error('[Orvex] Failed to schedule renewal alarm:', err);
  }
}

function triggerDesktopNotification(id: string, title: string, message: string): void {
  if (!ext.notifications?.create) return;
  const iconUrl =
    typeof ext.runtime?.getURL === 'function'
      ? ext.runtime.getURL('icons/icon-128.png')
      : 'icons/icon-128.png';

  // Pass only basic notification options (type, iconUrl, title, message)
  // so notifications work reliably across Chrome, Firefox Desktop, and Firefox for Android.
  try {
    const maybePromise = ext.notifications.create(id, {
      type: 'basic',
      iconUrl,
      title,
      message,
    });
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {
        // Ignore notification permission dismissal
      });
    }
  } catch {
    // Ignore notification creation errors
  }
}

let checkInFlight = false;

async function runBillingRolloverAndReminders(): Promise<void> {
  if (checkInFlight) return;
  checkInFlight = true;

  try {
    const { obligations, settings } = await ensureStorageDefaults();
    const todayYMD = getTodayYMD();
    let mutated = false;

    const updatedObligations = obligations.map((item) => {
      if (!item.nextBillingDate || !isValidYMD(item.nextBillingDate)) {
        return item;
      }

      let currentNextDate = item.nextBillingDate;
      if (currentNextDate < todayYMD) {
        const rolled = rollForwardBillingDate(currentNextDate, item.billing_cycle, todayYMD);
        if (rolled.rolled) {
          currentNextDate = rolled.date;
          mutated = true;
        }
      }

      let lastReminded = item.lastRemindedForDate;
      if (
        settings.reminderLeadDays > 0 &&
        item.reminderEnabled !== false &&
        lastReminded !== currentNextDate
      ) {
        const daysUntil = daysUntilYMD(currentNextDate, todayYMD);
        if (daysUntil >= 0 && daysUntil <= settings.reminderLeadDays) {
          const duePhrase =
            daysUntil === 0
              ? 'today'
              : daysUntil === 1
                ? 'tomorrow'
                : `in ${daysUntil} days`;

          triggerDesktopNotification(
            `orvex_rem_${item.id}_${currentNextDate}`,
            `Upcoming Renewal: ${item.name}`,
            `${formatCurrency(item.amount, item.currency)} (${item.billing_cycle}) renews ${duePhrase} (${currentNextDate}).`
          );

          lastReminded = currentNextDate;
          mutated = true;
        }
      }

      if (currentNextDate !== item.nextBillingDate || lastReminded !== item.lastRemindedForDate) {
        return {
          ...item,
          nextBillingDate: currentNextDate,
          lastRemindedForDate: lastReminded,
        };
      }
      return item;
    });

    if (mutated) {
      await saveObligationsList(updatedObligations);
    }
  } catch (err) {
    console.error('[Orvex] Renewal check failed:', err);
  } finally {
    checkInFlight = false;
  }
}

// Run setup and renewal checks on install/update and browser startup
ext.runtime?.onInstalled?.addListener?.(() => {
  scheduleRenewalAlarm();
  runBillingRolloverAndReminders();
});

ext.runtime?.onStartup?.addListener?.(() => {
  scheduleRenewalAlarm();
  runBillingRolloverAndReminders();
});

// Ensure periodic alarm is registered whenever background context wakes
try {
  const getRes = ext.alarms?.get?.(RENEWAL_ALARM_NAME);
  if (getRes && typeof getRes.then === 'function') {
    getRes
      .then((existing: unknown) => {
        if (!existing) scheduleRenewalAlarm();
      })
      .catch(() => scheduleRenewalAlarm());
  } else if (ext.alarms?.get) {
    ext.alarms.get(RENEWAL_ALARM_NAME, (existing: unknown) => {
      if (!existing) scheduleRenewalAlarm();
    });
  }
} catch {
  scheduleRenewalAlarm();
}

ext.alarms?.onAlarm?.addListener?.((alarm: { name?: string }) => {
  if (alarm?.name === RENEWAL_ALARM_NAME) {
    runBillingRolloverAndReminders();
  }
});

// Re-evaluate reminders when obligations or settings are updated
ext.storage?.onChanged?.addListener?.(
  (changes: Record<string, unknown>, areaName?: string) => {
    if (areaName && areaName !== 'local') return;
    if (changes[STORAGE_KEYS.OBLIGATIONS] || changes[STORAGE_KEYS.SETTINGS]) {
      runBillingRolloverAndReminders();
    }
  }
);

// Notify active content scripts on SPA history transitions so URL/title checks stay reactive
ext.tabs?.onUpdated?.addListener?.(
  (tabId: number, changeInfo: { status?: string; url?: string }) => {
    if (changeInfo.status === 'complete' || changeInfo.url) {
      try {
        const res = ext.tabs.sendMessage(tabId, { type: 'ORVEX_PAGE_UPDATED' });
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Content script not attached on restricted browser pages
          });
        }
      } catch {
        // Ignore restricted tabs
      }
    }
  }
);

// Optional message bridge fallback for saving obligations
ext.runtime?.onMessage?.addListener?.(
  (
    message: { type?: string; payload?: ObligationInput },
    _sender: unknown,
    sendResponse: (res: { ok: boolean; error?: string }) => void
  ) => {
    if (message?.type === 'ORVEX_SAVE_OBLIGATION' && message.payload) {
      addObligation(message.payload)
        .then(() => sendResponse({ ok: true }))
        .catch((err: unknown) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to save obligation',
          })
        );
      return true;
    }
    return false;
  }
);
