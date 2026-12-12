# Privacy Policy — Orvex - Subscription Manager

**Effective Date:** November 28, 2026

## Summary

**Orvex - Subscription Manager** is a 100% local-first, zero-account, zero-cloud browser extension. **Orvex collects, transmits, sells, logs, and shares zero user data.**

## Data Storage

- All subscription entries, custom categories, billing dates, currency preferences, and extension settings are stored strictly locally on your device using your browser's built-in WebExtension `storage.local` API.
- No account registration, sign-in, or cloud database is used or required.
- Uninstalling the extension or clicking **Clear All Data** in Orvex Settings permanently removes your stored records from browser local storage.

## Page Access & Checkout Detection

- To detect recurring subscription plans when you visit a checkout or pricing page, Orvex runs an on-device content script at `document_idle`.
- All page signal checks (URL/title patterns, payment gateway script/iframe detection, and recurring price/cycle parsing) execute strictly locally inside your browser tab in volatile memory.
- Browsing history, page contents, payment card details, and detected subscription records are **never** sent to any external server, third party, or analytics endpoint.

## Permissions Justification

- **`storage`**: Saves your tracked obligations, categories, and preferences locally on-device.
- **`alarms`**: Runs a periodic local background check to advance past-due recurring billing dates and check upcoming renewal windows.
- **`notifications`**: Displays optional local desktop reminders before an upcoming renewal date.
- **Host access (`http://*/*`, `https://*/*` via `content_scripts`)**: Allows the local checkout detector and Shadow DOM confirmation prompt to operate across merchant checkout pages without relying on external servers.

## Data Portability

You retain complete ownership and control of your records at all times. You can export your data to a local `.json` file or restore from a `.json` backup directly within the extension's Settings panel.

## License & Transparency

Orvex is free and open-source software licensed under the **GNU General Public License v3.0 (GPL-3.0)**. Anyone may inspect the full source code and verify that zero network telemetry or external data collection exists.
