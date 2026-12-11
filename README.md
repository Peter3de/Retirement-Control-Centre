## Retirement Control Centre v4.2 — Türkiye Edition

**Multi-Currency Retirement & Purchasing-Power Monitor**

Türkiye Edition monitors TRY term deposits, expenses, inflation-adjusted purchasing power, gold, and AUD/USD/EUR reserves. It retains the v4.0 validation, backup/restore, offline PWA and encrypted cross-device cloud-sync features.

Cloud sync accepts either the current Upstash variables (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) or the legacy Vercel KV variables (`KV_REST_API_URL`, `KV_REST_API_TOKEN`).

This is an independent personal planning and monitoring tool, not financial, tax, legal or investment advice.


## v4.2 changes (fixes from code review)

**Correctness**
- `/api/rates`: the TCMB parser never matched (`'\s\S'` in a string literal); fixed. Rates are now the buy/sell mid.
- `/api/inflation`: picks the latest period regardless of table order.
- Inflation is now applied by default: CPI index ratio if both indices are set, otherwise estimated from annual CPI since the **baseline date** (new field). The source is shown in Rates & inflation.
- "Apply setup" now snapshots baseline FX rates, baseline CPI and the baseline date; refuses to run if purchases exceed funds; asks before replacing an existing baseline.
- Withholding (stopaj) defaults to 17.5% (was 0%). **Check your bank's actual rate**, it varies by term and changes.
- Currency status now compares FX moves in *real* terms (after cumulative inflation) instead of a fixed +5% nominal trigger.
- Shortfalls now draw down the projected deposit.
- Gold: enter grams; value = grams × spot × USD/TRY. The calculator button now *adds* to holdings (with confirmation) instead of overwriting.
- Turkish number formats (`1.300.000`, `36,5`) parse correctly; AUD cents are kept; ₺ symbol shown.
- Alert icons reflect severity; "Updated" shows when market data was last checked; visible banner when live data fails.
- Mobile: the Investments tab is reachable.

**Security / data safety**
- Sync passphrase is no longer stored in localStorage (re-enter each session).
- Backup restore: whitelist of known fields, select values validated, no HTML injection into the print report, file/password inputs never persisted.
- Cloud sync: lookup key now derives from Sync ID **and** passphrase; writes require a write token (only its hash is stored); optimistic versioning rejects stale-device overwrites (409); loading from cloud asks for confirmation. Data saved by v4.1 still loads and is upgraded on the next save.
- `vercel.json`: CSP, nosniff, referrer and permissions headers; `/api/sync` is never cached.
- Service worker: no redirected/error responses cached, `skipWaiting`/`claim`, PNG + maskable + apple-touch icons.

**Tests**: `node tests/api.test.js` (no dependencies); `node tests/ui.test.js` (needs `npm i playwright`).

**Not changed**: no forward projection yet; the TCMB CPI page layout and goldprice.dev response shape could not be verified from the build sandbox; sync has no rate limiting.

**v4.2.1**: version label shown in the header; the inflation-tracking check now passes whenever inflation is tracked (baseline date, CPI indices or a typed value) and shows an actionable hint otherwise. Replace ALL files together when updating: `index.html` and `app.js` depend on each other.

**v4.3**: Capital top-ups for money that arrives in stages. Create the baseline with the first transfer, then record each later transfer (AUD amount, rate, fees). The deposit grows by the net TRY, the baseline grows by the same amount deflated by cumulative inflation (so Investable PPI is not flattered), and the USD safety-net baseline counts each top-up at that day's USD/TRY. Undo is available for the last entry.

**v4.4**: Scenario projection tab: 12/24/36 months, rate path (first-term then renewal rate), inflation and lira-depreciation assumptions, planned AUD transfers (month:amount), move month, her income start/indexation. Shows the deposit with and without her income in nominal, today's-lira and AUD terms, runway, and a chart.

**v4.4.1**: fixed: status stayed GREY ('Create a baseline') whenever apartment, vehicle and furnishings baselines were all 0. A baseline now counts as complete when the investable baseline is above zero.

**v4.5**: Simple / Detailed view (switch in the status bar, remembered per device, not part of backups).
- Simple (default): condensed dashboard (status, four cards, only the alerts that need attention, monthly cash flow, and a folded "More detail" section that says when a check needs attention); technical fields hidden (gold, foreign-currency holdings, baseline values, baseline FX and CPI indices, day-count basis, USD safety-net settings). Hidden values still count in every calculation.
- Detailed: everything visible; dashboard details open automatically.
- Intro banner removed. Phone dashboard length fell from about 3.3 screens to about 1.7.
