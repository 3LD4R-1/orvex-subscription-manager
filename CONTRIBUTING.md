# Contributing to Orvex - Subscription Manager

Thank you for your interest in contributing to **Orvex**! Pull requests, bug fixes, checkout selector improvements, and forks are always welcome.

## Core Architectural Principles

Before submitting changes, please ensure your contribution respects Orvex's core guarantees:
1. **100% Local-First & Zero Telemetry:** Never introduce remote API calls, cloud accounts, analytics, or external network requests. All user data must stay strictly inside WebExtension `storage.local`.
2. **Lightweight Content Scripts:** Keep checkout detection at `document_idle`, avoid continuous full-page `MutationObserver` loops, and never attach `unload` or `beforeunload` listeners (preserving browser Back/Forward cache).
3. **Cross-Browser & Mobile Ready:** Changes must work across Chrome MV3, Firefox Desktop (`140.0+`), and Firefox for Android (`142.0+`), scaling cleanly down to narrow mobile widths (`320px–380px`) without horizontal overflow.

---

## Local Development Setup

### Prerequisites
- **Node.js** `v20.19+` or `v22+`
- **npm** `v10+`

### 1. Install Dependencies
```bash
npm ci
```

### 2. Start Vite Dev Preview (UI Styling)
```bash
npm run dev
```

### 3. Type-Check Svelte & TypeScript
```bash
npm run check
```

### 4. Build Extension Targets
```bash
# Build both Chrome (dist-chrome/) and Firefox (dist-firefox/)
npm run build

# Or build individually:
npm run build:chrome
npm run build:firefox
```

### 5. Run Mozilla `web-ext` Linter
Every change targeting manifest, background, or UI files must pass `web-ext lint` with **zero errors**:
```bash
npx web-ext lint -s dist-firefox
```

### 6. Build Store & Source Release ZIPs (Optional)
```bash
npm run package
```

---

## Submitting a Pull Request

1. Fork the repository and create a descriptive feature or bugfix branch (`git checkout -b fix/checkout-currency-parser`).
2. Run `npm run check`, `npm run build`, and `npx web-ext lint -s dist-firefox` locally and verify zero errors.
3. Test the unpacked build in Chrome (`dist-chrome/`) and/or Firefox (`dist-firefox/`), including narrow mobile viewport widths if touching UI components.
4. Open a Pull Request filling out the PR template checklist.

By contributing to Orvex, you agree that your contributions will be licensed under the [GNU General Public License v3.0](./LICENSE).
