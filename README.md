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

**v5.0 (final Türkiye edition)**
- Five tabs: Dashboard, Setup (Capital & purchases, Rates & inflation), Money (Assets, Expenses, Income & deposit), Plan, Settings.
- Quick setup on first run: six questions create the baseline.
- Purchases paid from the deposit (apartment, vehicle, furnishings) move money into the asset on both the current and baseline side, so total PPI is unchanged and the purchase is not read as a loss. Undo supported.
- Stopaj set automatically from the deposit term (17.5% up to 180 days, 15% up to 365, 10% beyond, as at December 2026); untick to enter your own.
- Renewal tracker: date placed + term = next renewal, a warning within 7 days, and a downloadable .ics calendar reminder (3-day alert).
- Gold: the calculator defaults to grams; Gold held shows its troy-ounce equivalent.

**v5.1 (last Türkiye update)**
- AUD appears only for the initial conversion and for top-ups from Australia (Capital screen and the planned-transfer box in Plan). Everything else is USD/TRY: the currency monitor, the dollar holdings, the projection's dollar value and depreciation assumption. EUR and AUD holdings and the AUD/EUR baseline rates are gone.
- Currency factor is now graded on the lira's real loss against the dollar since the baseline (after cumulative inflation): under 5% green, 5-10% yellow, 10-20% orange, 20%+ red.
- Possible investment property: a field in Capital setup, a current and baseline asset, net rental income in cash flow, a "purchase paid from the deposit" option, and a possible purchase in the projection (month, price, net rent; flagged if the deposit cannot afford it). Property is treated as holding its real value; it is not part of Investable PPI.
- General insurance under Expenses: car (kasko and traffic), home and earthquake (DASK), entered as annual premiums and spread over 12 months.
- "Her income" is now Sevilay's income throughout.
- If you had saved AUD or EUR holdings or EUR rates, they are ignored; re-enter any such money as a USD holding.

**v5.2: Turkish (Türkçe)**
- A **Language** switch in the status bar (English / Türkçe). It is remembered on each device and is not part of backups or sync. A first visit from a Turkish-language browser opens in Turkish.
- All screens, messages, pop-ups, the printed report and the page title are translated. Numbers and dates follow Turkish style on screen (1.300.000 and 36,5; 14 Ara 2026) while calculations are unchanged, and Turkish-style amounts such as 1.234,56 can be typed.
- All wording lives in `lang-tr.js`: one line per phrase, English then Turkish. `{1}`, `{2}` are filled in by the app. Write numbers in English style inside the file (the app converts them). Anything missing simply shows in English.
- To add another language, copy `lang-tr.js`, translate the right-hand side and register it in the Language list.
- Fixed: the "Currency & CPI" wording in a few hints and the Plan screen now matches the real screen names.

**v5.3: calculation audit**
- Every calculation was re-checked against an independent second implementation written from the User Guide definitions: 1,500 random scenarios (54,000 comparisons), 150 random sequences of top-ups and purchases against a ledger, 400 random projections, the PPI properties (100 on baseline day; 100 / 1.10 after 10% inflation; the dollar hedge; top-ups move PPI part-way to 100; purchases leave total PPI unchanged; undo restores), stopaj and renewal dates, gold, and 24,000 number round-trips in English and Turkish style. No arithmetic errors were found. Run it with `node tests/audit.test.js`.
- Fixed: nonsense input (for example inflation of -100%) could print "Infinity" or "NaN". Inflation figures are now floored at -50% wherever they are used. A 400-round stress test of blank, negative, huge and non-numeric input across every field, in both languages, now passes.
- Negative real return is shown in red.
- The code now supports editions (used by the separate Family Budget Centre).

**v5.4**
- The Investable PPI figure now takes the same colour as its alert and the status key (100+ green, 95-100 yellow, 90-95 orange, under 90 red; grey before a baseline exists). Before, the number was always green even when an alert warned.
- Credit wording: footer and printed report now credit the project owner and Claude (made by Anthropic) and state the app is not affiliated with Anthropic. The Turkish wording is updated to match.

**v5.5**
- Vehicle and furnishings only lose value, so they are no longer counted in Total net worth or Total PPI. They stay on the Assets screen under "Items that lose value" for your records, and the headline Investable PPI and the status colour never included them. The purchase-from-deposit entry still works for them.
- Plan chart: the dashed lines now show the plain lira amount beside the solid lines (what the deposit buys in today's lira), with a sentence explaining that a falling solid line means interest after stopaj is below inflation even while the lira amount grows.
- The Expense Coverage card now says it compares interest with today's expenses, before inflation.
