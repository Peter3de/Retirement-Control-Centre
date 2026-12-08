## Retirement Control Centre v3.0

Built directly from the complete audited v2.9 source package.

Retains:
- Selectable deposit terms and 360/365-day basis
- Audited deposit calculations
- Gold calculator
- AUD, USD and EUR holdings
- TRY-versus-USD safety-net monitoring
- Dashboard and print reporting

v3.0 correction:
- Removes the unsafe near-zero fallback from the USD stress calculation
- Rejects blank, zero, negative and out-of-range stress rates
- Shows current and maturity USD values at the assumed stress rate
- Uses clearer stress-analysis labels

Upload all root files and the complete `api` folder to the GitHub repository root.
