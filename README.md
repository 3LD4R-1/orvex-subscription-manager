# Orvex - Subscription Manager

**Orvex** is a 100% local-first, zero-account, zero-telemetry browser extension (Manifest V3) for **Chrome**, **Microsoft Edge**, **Firefox Desktop**, and **Firefox for Android** that automatically detects online subscriptions on checkout pages and tracks recurring financial obligations in one clean dashboard.

## Install

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgfgojepdoglnahmejagchimfganbcbj)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-Install-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/en-US/firefox/addon/orvex-subscription-manager/)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Microsoft_Edge_Add--ons-Install-0078D7?style=for-the-badge)](https://microsoftedge.microsoft.com/addons/detail/orvex-subscription-mana/jfoeoaogicpbhceplanjkdnoapidmnan)

- **Chrome, Brave, Opera, Vivaldi, & Arc:** Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/hgfgojepdoglnahmejagchimfganbcbj)
- **Firefox (Desktop & Android):** Install from [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/orvex-subscription-manager/)
- **Microsoft Edge:** Install from [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/orvex-subscription-mana/jfoeoaogicpbhceplanjkdnoapidmnan)

---

## Features

- **Smart, Lightweight Checkout Auto-Detection**
  - Runs strictly at `document_idle` with zero continuous `MutationObserver` loops and zero `unload` listeners (preserving browser Back/Forward cache).
  - Dynamically scans for recurring prices and billing cycles when checkout/billing/pricing URLs or titles are visited, when payment gateway frames/scripts load (**Stripe, PayPal, Paddle, LemonSqueezy, Braintree, Chargebee**), or when subscription action buttons (`Subscribe`, `Upgrade`, `Start Trial`, `Checkout`, `Pay`) are clicked.
  - Displays an isolated **Shadow DOM** confirmation prompt pre-filled with the detected service name, amount, currency, billing cycle, and calculated next billing date—rendering as a compact corner card on desktop and a responsive bottom sheet on mobile screens (`<= 640px`).
- **Desktop & Mobile Ready (Including Firefox for Android)**
  - Responsive popup UI scaling smoothly across mobile viewports (`w-full` up to `sm:w-[380px]`) with touch-friendly controls and zero horizontal overflow.
  - Cross-browser Manifest V3 support targeting Chromium browsers, Firefox Desktop (`140.0+`), and Firefox for Android (`142.0+`).
- **Universal Obligation Tracker & Full Local CRUD**
  - Track missed subscriptions alongside **Rent**, **Utility Bills**, **IOUs**, or custom color-coded categories.
  - Edit or delete any obligation card instantaneously, backed directly by WebExtension `storage.local`.
- **Multi-Currency & Normalized Spend Summary**
  - Supports `USD ($)`, `EUR (€)`, `GBP (£)`, `AZN (₼)`, `TRY (₺)`, `CAD (CA$)`, `AUD (A$)`, `CHF`, `JPY (¥)`, `INR (₹)`, `PLN (zł)`, and `BRL (R$)`.
  - Calculates normalized **Total Monthly Spend** and annual projections across **Weekly**, **Monthly**, and **Yearly** cycles.
- **Next Billing Date & Local Renewal Reminders**
  - Automatically rolls past-due `nextBillingDate` entries forward by their Weekly, Monthly, or Yearly cycle.
  - Configurable local renewal notifications (`Off`, `1 day before`, `3 days before` [default], or `7 days before`) compatible with desktop and Firefox for Android.
- **Search, Filter & Sort**
  - Instant search bar, category filter pills (`All`, `Subscriptions`, `Rent`, `Utility Bills`, `IOUs`, plus custom categories), countdown badges (`Due today`, `Due in 2d`), and sorting (`Next Due Date`, `Cost: High to Low`, `Cost: Low to High`, `Name: A–Z`).
- **Local JSON Data Portability**
  - One-click **Export Data (JSON)**, **Import Data (JSON)**, and **Clear All Data** (with confirmation) inside Settings.

---

## Privacy & Zero-Telemetry Architecture

Orvex requires **zero accounts**, **zero cloud servers**, and **zero API keys**:
- **Zero Data Collection:** No analytics, tracking pixels, crash reporters, or remote API calls exist anywhere in the codebase.
- **On-Device Only:** Every record stays in your browser's local `storage.local` database. See [PRIVACY.md](./PRIVACY.md) for full details.

---

## Reproducible Build Instructions (Chrome, Firefox & Mozilla AMO Reviewers)

### Prerequisites
- **Operating System:** Windows, macOS, or Linux
- **Node.js:** `v20.19.0+` or `v22.x+` (LTS recommended; verified with Node `v22+` / `v26.x`)
- **npm:** `v10+` (bundled with Node.js)

### 1. Install Dependencies
From the root of the extracted source repository, run:

```bash
npm install
```

*(For a strict lockfile install in CI or clean environments, run `npm ci`.)*

### 2. Type-Check (Optional Verification)
```bash
npm run check
```

### 3. Build Unpacked Extensions

- **Build both Chrome and Firefox targets:**
  ```bash
  npm run build
  ```
  - Chrome Manifest V3 output is generated in `dist-chrome/`
  - Firefox Manifest V3 output (supporting both Firefox Desktop `140.0+` and Firefox for Android `142.0+`) is generated in `dist-firefox/` via `scripts/postbuild-firefox.mjs`

- **Or build a single target:**
  ```bash
  npm run build:chrome
  npm run build:firefox
  ```

### 4. Lint Firefox Package with `web-ext`
```bash
npx web-ext lint -s dist-firefox
```

### 5. Package Store & Source Release ZIPs
```bash
npm run package
```
This creates three archives inside `releases/`:
- `releases/orvex-chrome.zip` — Chrome Web Store upload archive (`dist-chrome/` contents at ZIP root)
- `releases/orvex-firefox.zip` — Firefox AMO upload archive for Desktop & Android (`dist-firefox/` contents at ZIP root)
- `releases/orvex-source.zip` — Clean reproducible source archive for Mozilla AMO review

---

## Loading Unpacked in Your Browser

### Google Chrome / Chromium / Brave / Edge
1. Run `npm run build:chrome`.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist-chrome/` folder.

### Mozilla Firefox Desktop (140+) & Firefox for Android (142+)
1. Run `npm run build:firefox`.
2. On Firefox Desktop, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `dist-firefox/manifest.json`.
3. To test on Firefox for Android via USB debugging, run `npx web-ext run -s dist-firefox -t firefox-android --adb-device <DEVICE_ID>`.

---

## Project Structure

```text
├── .github/                      # GitHub Actions CI & Issue/PR templates
├── manifest.json                 # Base Manifest V3 definition
├── public/icons/                 # Orvex 16px, 48px, 128px extension icons
├── scripts/
│   ├── postbuild-chrome.mjs      # Finalizes dist-chrome/ output
│   ├── postbuild-firefox.mjs     # Adapts dist-firefox/manifest.json for Firefox Desktop & Android
│   └── package-release.mjs       # Builds Chrome, Firefox, and clean source ZIP archives
├── src/
│   ├── App.svelte                # Responsive popup root view router & header
│   ├── background/index.ts       # Cross-browser MV3 alarms, rollover & local notifications
│   ├── content/index.ts          # Smart document_idle checkout signal detector & Shadow DOM host
│   ├── content/Overlay.svelte    # Responsive checkout confirmation card / mobile bottom sheet
│   ├── components/
│   │   ├── Dashboard.svelte      # Monthly spend summary, search, filters, sorting & CRUD cards
│   │   ├── ManualEntryForm.svelte# Add/Edit obligation form with currencies, cycles & reminders
│   │   ├── SettingsModal.svelte  # Preferences, reminder lead time & JSON Export/Import/Clear
│   │   └── CategoryBadge.svelte  # Category color avatars and pills
│   └── lib/
│       ├── storage.ts            # Cross-browser storage.local CRUD, rollover & JSON portability
│       ├── currencies.ts         # Multi-currency formatting & monthly normalization
│       └── dates.ts              # Timezone-safe YYYY-MM-DD cycle math & countdown helpers
├── CONTRIBUTING.md               # Contribution & local development guide
├── LICENSE                       # GNU General Public License v3.0
└── PRIVACY.md                    # Zero-data-collection privacy policy
```

---

## Project Status

Orvex v1.0 is a feature-complete, local-first utility released under the GPL-3.0 license. Built as an AI-assisted open-source project—pull requests, bug fixes, and forks are always welcome.

See [CONTRIBUTING.md](./CONTRIBUTING.md) to get started with local development.

---

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](./LICENSE) file for the full license text.
