import { mount, unmount } from 'svelte';
import Overlay from './Overlay.svelte';
import { addObligation, getSettings } from '../lib/storage';
import type { BillingCycle } from '../lib/currencies';

/**
 * Orvex Smart, Lightweight Checkout Detector
 * - Runs at document_idle
 * - Zero continuous full-page MutationObserver loops
 * - Zero unload / beforeunload listeners (100% bfcache-friendly)
 * - Dynamically triggers debounced DOM scanning on:
 *   (a) URL or page title matching checkout/billing/pricing patterns
 *   (b) Known payment gateway iframe or script appearing in DOM
 *       (Stripe, PayPal, Paddle, LemonSqueezy, Braintree, Chargebee)
 *   (c) User clicks on buttons/links containing subscription keywords
 *       ('Subscribe', 'Upgrade', 'Start Trial', 'Checkout', 'Pay')
 */

const HOST_ELEMENT_ID = 'orvex-checkout-overlay-host';

const URL_CHECKOUT_REGEX =
  /(?:\/|[?&=_.-])(checkout|check-out|billing|subscribe|subscription|pricing|plans?|upgrade|payment|pay|order-summary)(?:\/|[?&=#_.-]|$)/i;

const CHECKOUT_HOST_REGEX =
  /(?:^|\.)(checkout\.stripe\.com|buy\.stripe\.com|billing\.stripe\.com|lemonsqueezy\.com|paddle\.com|chargebee\.com|paypal\.com)$/i;

const TITLE_CHECKOUT_REGEX =
  /\b(checkout|check\s*out|billing|subscribe|subscription|pricing|choose\s+(?:a\s+|your\s+)?plan|upgrade|start\s+(?:your\s+|free\s+)?trial|payment|complete\s+(?:your\s+)?order)\b/i;

const GATEWAY_DOM_SELECTOR = [
  // Stripe
  'script[src*="js.stripe.com"]',
  'script[src*="checkout.stripe.com"]',
  'iframe[src*="stripe.com"]',
  'iframe[name^="__privateStripeFrame"]',
  // PayPal
  'script[src*="paypal.com/sdk/js"]',
  'script[src*="paypalobjects.com"]',
  'iframe[src*="paypal.com"]',
  'iframe[name*="paypal" i]',
  // Paddle
  'script[src*="cdn.paddle.com"]',
  'script[src*="paddle.com/paddle.js"]',
  'iframe[src*="paddle.com"]',
  'iframe.paddle-frame',
  // LemonSqueezy
  'script[src*="lemonsqueezy.com"]',
  'iframe[src*="lemonsqueezy.com"]',
  // Braintree
  'script[src*="braintreegateway.com"]',
  'iframe[name^="braintree-"]',
  'iframe[id^="braintree-"]',
  // Chargebee
  'script[src*="js.chargebee.com"]',
  'iframe[src*="chargebee.com"]',
  'iframe[id*="cb-frame"]',
].join(', ');

const GATEWAY_ATTR_REGEX =
  /(stripe\.com|__privateStripeFrame|paypal\.com|paypalobjects\.com|paddle\.com|paddle-frame|lemonsqueezy\.com|braintreegateway\.com|braintree-|chargebee\.com|cb-frame)/i;

const CLICK_KEYWORD_REGEX =
  /\b(subscribe|upgrade|start\s+(?:your\s+|a\s+|free\s+)?trial|free\s+trial|checkout|check\s+out|pay(?:\s+now)?)\b/i;

interface DetectedSubscription {
  name: string;
  amount: number;
  currency: string;
  cycle: BillingCycle;
}

const handledSignatures = new Set<string>();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let followUpTimer: ReturnType<typeof setTimeout> | null = null;
let activeMount: Record<string, any> | null = null;

function hasUrlOrTitleSignal(): boolean {
  const { hostname, pathname, search, hash } = window.location;
  if (CHECKOUT_HOST_REGEX.test(hostname)) return true;
  if (URL_CHECKOUT_REGEX.test(`${pathname}${search}${hash}`)) return true;
  if (document.title && TITLE_CHECKOUT_REGEX.test(document.title)) return true;
  return false;
}

function hasGatewayDomSignal(): boolean {
  try {
    return Boolean(document.querySelector(GATEWAY_DOM_SELECTOR));
  } catch {
    return false;
  }
}

function isGatewayElement(el: Element): boolean {
  if (!(el instanceof HTMLIFrameElement || el instanceof HTMLScriptElement)) {
    return false;
  }
  const src = el.getAttribute('src') || '';
  const name = el.getAttribute('name') || '';
  const id = el.id || '';
  const cls = typeof el.className === 'string' ? el.className : '';
  return GATEWAY_ATTR_REGEX.test(`${src} ${name} ${id} ${cls}`);
}

const SYMBOL_TO_CURRENCY: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₼': 'AZN',
  '₺': 'TRY',
  '¥': 'JPY',
  '₹': 'INR',
  'zł': 'PLN',
  'CA$': 'CAD',
  'A$': 'AUD',
  'R$': 'BRL',
};

function parseAmountString(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Handle European format like 12,99 or 1.299,00 vs US 1,299.00
  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  if (lastComma > lastDot) {
    // Comma acts as decimal separator (e.g. 9,99 or 1.200,50)
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    // Dot acts as decimal separator (e.g. 1,299.00)
    normalized = cleaned.replace(/,/g, '');
  }

  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value) || value <= 0 || value > 100000) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

function mapCycleToken(token: string): BillingCycle {
  const lower = token.toLowerCase();
  if (lower.startsWith('wk') || lower.startsWith('week')) return 'weekly';
  if (lower.startsWith('yr') || lower.startsWith('year') || lower.startsWith('annual')) {
    return 'yearly';
  }
  return 'monthly';
}

function inferServiceName(sampleText: string): string {
  // 1. Explicit "Subscribe to X" phrase (common on Stripe Checkout)
  const subToMatch = sampleText.match(/Subscribe to\s+([^\n\r|•—–-]{2,40})/i);
  if (subToMatch?.[1]) {
    return subToMatch[1].trim();
  }

  // 2. OpenGraph site_name or application-name meta tags
  const metaSite =
    document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content ||
    document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content;
  if (metaSite && metaSite.trim().length >= 2 && metaSite.trim().length <= 42) {
    return metaSite.trim();
  }

  // 3. Cleaned document.title
  if (document.title) {
    const cleaned = document.title
      .replace(/\b(checkout|billing|pricing|plans?|subscribe|payment|complete order)\b/gi, '')
      .replace(/^[\s|•—–:-]+|[\s|•—–:-]+$/g, '')
      .trim();
    if (cleaned.length >= 2 && cleaned.length <= 42) {
      return cleaned;
    }
  }

  // 4. Domain fallback (e.g. app.linear.app -> Linear)
  const parts = window.location.hostname.replace(/^www\./i, '').split('.');
  const core =
    parts.length >= 3 && ['checkout', 'pay', 'buy', 'billing', 'app', 'store'].includes(parts[0])
      ? parts[1]
      : parts[0];
  if (core) {
    return core.charAt(0).toUpperCase() + core.slice(1);
  }
  return 'Subscription';
}

function extractSubscriptionFromText(text: string): DetectedSubscription | null {
  if (!text) return null;

  // Pattern 1: Symbol + Amount + Cycle (e.g., "$14.99 / mo", "€9,99 per month", "₼15.00/monthly", "$99 billed annually")
  const symbolFirstRegex =
    /(CA\$|A\$|R\$|[$€£₼₺¥₹])\s*([0-9]{1,6}(?:[.,][0-9]{2,3})?(?:[.,][0-9]{2})?)\s*(?:USD|EUR|GBP|AZN|TRY|CAD|AUD|CHF|JPY|INR|PLN|BRL)?\s*(?:\/|\bper\s+|\bevery\s+|\bbilled\s+)?\s*\b(mo(?:nth(?:ly)?)?|yr|year(?:ly)?|annual(?:ly)?|wk|week(?:ly)?)\b/i;

  const m1 = text.match(symbolFirstRegex);
  if (m1) {
    const symbol = m1[1];
    const amount = parseAmountString(m1[2]);
    if (amount !== null) {
      const currency = SYMBOL_TO_CURRENCY[symbol] || 'USD';
      const cycle = mapCycleToken(m1[3]);
      return {
        name: inferServiceName(text),
        amount,
        currency,
        cycle,
      };
    }
  }

  // Pattern 2: Amount + ISO Code / Suffix Symbol + Cycle (e.g., "19.99 EUR / month", "15.00 AZN monthly", "29,99 zł / mo")
  const codeAfterRegex =
    /\b([0-9]{1,6}(?:[.,][0-9]{2})?)\s*(USD|EUR|GBP|AZN|TRY|CAD|AUD|CHF|JPY|INR|PLN|BRL|zł|₼|₺|€|£)\s*(?:\/|\bper\s+|\bevery\s+|\bbilled\s+)?\s*\b(mo(?:nth(?:ly)?)?|yr|year(?:ly)?|annual(?:ly)?|wk|week(?:ly)?)\b/i;

  const m2 = text.match(codeAfterRegex);
  if (m2) {
    const amount = parseAmountString(m2[1]);
    if (amount !== null) {
      const rawCurr = m2[2];
      const currency = SYMBOL_TO_CURRENCY[rawCurr] || rawCurr.toUpperCase();
      const cycle = mapCycleToken(m2[3]);
      return {
        name: inferServiceName(text),
        amount,
        currency,
        cycle,
      };
    }
  }

  return null;
}

function scanDomForSubscription(): DetectedSubscription | null {
  if (!document.body) return null;

  // Priority pass: targeted checkout summary containers
  const prioritySelectors = [
    '[class*="ProductSummary" i]',
    '[class*="OrderSummary" i]',
    '[class*="checkout-summary" i]',
    '[class*="billing-summary" i]',
    '[class*="plan-summary" i]',
    '[role="dialog"]',
    'main',
  ];

  for (const sel of prioritySelectors) {
    const nodes = document.querySelectorAll<HTMLElement>(sel);
    for (let i = 0; i < Math.min(nodes.length, 5); i++) {
      const el = nodes[i];
      if (el.id === HOST_ELEMENT_ID) continue;
      const snippet = (el.innerText || '').slice(0, 6000);
      const found = extractSubscriptionFromText(snippet);
      if (found) return found;
    }
  }

  // Bounded fallback pass on visible body text
  const bodySnippet = (document.body.innerText || '').slice(0, 20000);
  return extractSubscriptionFromText(bodySnippet);
}

const OVERLAY_STYLES = `
  :host {
    all: initial;
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 2147483647;
    display: block;
    max-width: calc(100vw - 24px);
  }
  * {
    box-sizing: border-box;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  }
  .orvex-card {
    width: 340px;
    max-width: 100%;
    background: #ffffff;
    color: #0f172a;
    border-radius: 16px;
    padding: 16px;
    border: 1px solid rgba(99, 102, 241, 0.24);
    box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.18), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
    animation: orvexSlideIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .orvex-sheet-handle {
    display: none;
  }
  @keyframes orvexSlideIn {
    from { opacity: 0; transform: translateY(12px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes orvexSheetUp {
    from { opacity: 0; transform: translateY(100%); }
    to { opacity: 1; transform: translateY(0); }
  }
  .orvex-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
  }
  .orvex-brand {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .orvex-logo {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .orvex-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.25;
  }
  .orvex-subtitle {
    margin: 2px 0 0;
    font-size: 11px;
    font-weight: 500;
    color: #64748b;
  }
  .orvex-close {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-size: 20px;
    line-height: 1;
    padding: 2px 6px;
    border-radius: 6px;
    cursor: pointer;
  }
  .orvex-close:hover {
    color: #0f172a;
    background: #f1f5f9;
  }
  .orvex-error {
    margin: 0 0 10px;
    padding: 6px 10px;
    border-radius: 8px;
    background: #fff1f2;
    color: #be123c;
    font-size: 11px;
    font-weight: 500;
  }
  .orvex-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .orvex-row {
    display: grid;
    grid-template-columns: 1.1fr 1fr 1.1fr;
    gap: 8px;
  }
  .orvex-billing-row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
  }
  .orvex-flex-1 {
    flex: 1;
  }
  .orvex-remind-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 2px;
    font-size: 11px;
    font-weight: 600;
    color: #334155;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
  }
  .orvex-remind-toggle input {
    accent-color: #4f46e5;
    cursor: pointer;
  }
  .orvex-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .orvex-field label {
    font-size: 11px;
    font-weight: 600;
    color: #475569;
  }
  .orvex-field input,
  .orvex-field select {
    width: 100%;
    padding: 6px 8px;
    font-size: 12px;
    color: #0f172a;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    outline: none;
  }
  .orvex-field input:focus,
  .orvex-field select:focus {
    background: #ffffff;
    border-color: #4f46e5;
    box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.18);
  }
  .orvex-actions {
    display: flex;
    gap: 8px;
    margin-top: 4px;
  }
  .orvex-btn {
    flex: 1;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 600;
    border-radius: 10px;
    border: none;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }
  .orvex-btn-secondary {
    background: #f1f5f9;
    color: #334155;
  }
  .orvex-btn-secondary:hover {
    background: #e2e8f0;
  }
  .orvex-btn-primary {
    flex: 1.5;
    background: #4f46e5;
    color: #ffffff;
  }
  .orvex-btn-primary:hover {
    background: #4338ca;
  }
  .orvex-btn-primary:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .orvex-saved {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 2px;
  }
  .orvex-check-badge {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: #ecfdf5;
    color: #059669;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .orvex-saved-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
  }
  .orvex-saved-sub {
    margin: 2px 0 0;
    font-size: 12px;
    color: #64748b;
  }

  /* Responsive Mobile Bottom Bar / Sheet (Firefox for Android & narrow viewports <= 640px) */
  @media (max-width: 640px) {
    :host {
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      max-width: 100vw;
    }
    .orvex-card {
      width: 100%;
      max-width: 100%;
      border-radius: 20px 20px 0 0;
      border-left: none;
      border-right: none;
      border-bottom: none;
      border-top: 1px solid rgba(99, 102, 241, 0.28);
      padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0px));
      box-shadow: 0 -10px 25px -5px rgba(15, 23, 42, 0.2);
      animation: orvexSheetUp 0.24s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .orvex-sheet-handle {
      display: block;
      width: 36px;
      height: 4px;
      border-radius: 9999px;
      background: #cbd5e1;
      margin: 0 auto 10px;
    }
    .orvex-close {
      min-width: 36px;
      min-height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
    }
    .orvex-row {
      grid-template-columns: 1fr 1fr;
    }
    .orvex-row .orvex-field:first-child {
      grid-column: 1 / -1;
    }
    .orvex-billing-row {
      flex-wrap: wrap;
      align-items: center;
    }
    .orvex-field input,
    .orvex-field select {
      min-height: 42px;
      padding: 8px 10px;
      font-size: 14px;
      border-radius: 10px;
    }
    .orvex-remind-toggle {
      min-height: 42px;
      padding: 8px 4px;
      font-size: 13px;
    }
    .orvex-remind-toggle input {
      width: 18px;
      height: 18px;
    }
    .orvex-actions {
      gap: 10px;
      margin-top: 6px;
    }
    .orvex-btn {
      min-height: 44px;
      font-size: 14px;
      border-radius: 12px;
    }
  }
`;

function teardownOverlay() {
  if (activeMount) {
    try {
      unmount(activeMount);
    } catch {
      // Ignore unmount errors if host already detached
    }
    activeMount = null;
  }
  document.getElementById(HOST_ELEMENT_ID)?.remove();
}

function mountConfirmationOverlay(detected: DetectedSubscription, signature: string) {
  if (document.getElementById(HOST_ELEMENT_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ELEMENT_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = OVERLAY_STYLES;
  shadowRoot.appendChild(styleEl);

  const container = document.createElement('div');
  shadowRoot.appendChild(container);

  activeMount = mount(Overlay, {
    target: container,
    props: {
      detected,
      onConfirm: async (finalData) => {
        handledSignatures.add(signature);
        const payload = {
          name: finalData.name,
          amount: finalData.amount,
          currency: finalData.currency,
          billing_cycle: finalData.cycle,
          category_id: 'cat_subscriptions',
          nextBillingDate: finalData.nextBillingDate,
          reminderEnabled: finalData.reminderEnabled,
          is_auto_detected: true,
          source_url: window.location.href,
        };

        try {
          // Save directly to WebExtension storage.local
          await addObligation(payload);
        } catch {
          // Fallback message bridge if storage context is ever restricted
          const runtime =
            (globalThis as Record<string, any>).browser?.runtime ??
            (typeof chrome !== 'undefined' ? chrome.runtime : undefined);
          await runtime?.sendMessage?.({ type: 'ORVEX_SAVE_OBLIGATION', payload });
        }

        setTimeout(() => {
          teardownOverlay();
        }, 900);
      },
      onDismiss: () => {
        handledSignatures.add(signature);
        teardownOverlay();
      },
    },
  });
}

async function runDetectionScan() {
  if (document.getElementById(HOST_ELEMENT_ID)) return;

  try {
    const settings = await getSettings();
    if (!settings.smartDetectionEnabled) return;
  } catch {
    // Proceed with default enabled behavior if storage read fails momentarily
  }

  const detected = scanDomForSubscription();
  if (!detected) return;

  const signature = `${window.location.hostname}|${detected.name.toLowerCase()}|${detected.amount}|${detected.currency}|${detected.cycle}`;
  if (handledSignatures.has(signature)) return;

  mountConfirmationOverlay(detected, signature);
}

function scheduleScan(delayMs = 350, withFollowUp = false) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    runDetectionScan();
  }, delayMs);

  if (withFollowUp) {
    if (followUpTimer) clearTimeout(followUpTimer);
    followUpTimer = setTimeout(() => {
      followUpTimer = null;
      runDetectionScan();
    }, 1400);
  }
}

function evaluatePageSignals() {
  if (hasUrlOrTitleSignal() || hasGatewayDomSignal()) {
    scheduleScan(300);
  }
}

// Signal (b): Capture-phase load listener catches dynamically injected gateway <script> & <iframe>
// elements without any DOM MutationObserver overhead.
document.addEventListener(
  'load',
  (event: Event) => {
    const target = event.target;
    if (target instanceof Element && isGatewayElement(target)) {
      scheduleScan(400, true);
    }
  },
  { capture: true, passive: true }
);

// Signal (c): Passive click listener on subscription/checkout action buttons or links
document.addEventListener(
  'click',
  (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(`#${HOST_ELEMENT_ID}`)) return;

    const interactive = target.closest(
      'button, a, [role="button"], input[type="submit"], input[type="button"]'
    );
    if (!interactive) return;

    const labelText = (
      interactive.getAttribute('aria-label') ||
      (interactive as HTMLInputElement).value ||
      interactive.textContent ||
      ''
    )
      .slice(0, 140)
      .trim();

    if (labelText && CLICK_KEYWORD_REGEX.test(labelText)) {
      scheduleScan(400, true);
    }
  },
  { passive: true }
);

// bfcache-safe navigation signals (strictly no unload / beforeunload listeners)
window.addEventListener('popstate', () => evaluatePageSignals(), { passive: true });
window.addEventListener('hashchange', () => evaluatePageSignals(), { passive: true });
window.addEventListener('pageshow', () => evaluatePageSignals(), { passive: true });

// Background SPA route update notification
const extRuntime: any =
  (globalThis as Record<string, any>).browser?.runtime ??
  (typeof chrome !== 'undefined' ? chrome.runtime : undefined);

extRuntime?.onMessage?.addListener((msg: { type?: string }) => {
  if (msg?.type === 'ORVEX_PAGE_UPDATED') {
    evaluatePageSignals();
  }
});

// Initial idle check for Signal (a) & Signal (b)
evaluatePageSignals();
