# Retirement Control Centre v2.1

## Added in v2.1
- Automated cumulative inflation when official baseline and latest CPI index values are available.
- Baseline CPI index and latest CPI index inputs.
- One-click baseline CPI capture.
- Manual fallback when the official page does not expose a parseable index.
- Explanation notes for cumulative inflation, capital reconciliation, baselines, deposits, currency monitoring and vehicle replacement.
- Preserves automated official currency conversion and annual Turkish CPI from v2.0.

## Cumulative inflation
The app uses `(latest CPI index / baseline CPI index - 1) * 100`. Set the baseline CPI index when retirement begins. If no index is available, set cumulative inflation to 0% on the baseline date and maintain it manually until the feed supplies both index values.

## Deploy
Replace all existing repository files and upload the `api` folder. Commit to GitHub; Vercel should redeploy automatically.

## Storage
Values remain browser-local and do not yet synchronise across devices.
