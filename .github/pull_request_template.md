## Summary
Briefly describe what this Pull Request changes and why.

## Related Issue
Closes #

## Verification Checklist
- [ ] `npm run check` passes with zero errors and warnings
- [ ] `npm run build` succeeds for both `dist-chrome/` and `dist-firefox/`
- [ ] `npx web-ext lint -s dist-firefox` reports **0 errors**
- [ ] UI changes scale cleanly across mobile (`320px–380px`) and desktop viewports with no horizontal overflow
- [ ] Preserves Orvex's 100% local-first, zero-telemetry architecture (no external network calls, no continuous full-page `MutationObserver`, no `unload` listeners)
