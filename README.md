# Retirement Control Centre v2.0

## New automation
- Daily official AUD/TRY, USD/TRY and EUR/TRY conversion rates via a Vercel serverless function.
- Official Turkish annual CPI retrieval via a serverless function.
- One automatic check per 24 hours, plus a manual refresh button.
- Last successful values are cached in the browser.
- Manual fallback remains available.
- Adds total funds allocated to Türkiye and capital reconciliation.
- Bank name remains fully editable.

## Deploy
Upload all files and the `api` folder to the root of the GitHub repository. Vercel detects Node serverless functions automatically. No API key is required for these two public official endpoints.

## Notes
The CPI parser depends on the official page structure. If that structure changes, the dashboard safely preserves the prior/manual value and displays an unavailable warning. Values remain browser-local and do not yet synchronise between devices.
