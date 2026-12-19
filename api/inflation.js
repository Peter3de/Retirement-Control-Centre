// Scrapes the latest monthly row from TCMB's inflation page. Row order on the page does not matter:
// every "MM-YYYY annual monthly" row is parsed and the most recent period wins.
// Column order on the page is: period, annual (year-on-year) %, monthly %. The monthly range check below
// also catches the columns ever being swapped, because an annual-sized figure cannot pass as a monthly change.
const UA = 'Mozilla/5.0 (compatible; RetirementControlCentre/5.5)';
module.exports = async function handler(req, res) {
  try {
    const q = await fetch('https://www.tcmb.gov.tr/wps/wcm/connect/en/tcmb+en/main+menu/statistics/inflation+data', {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en', Accept: 'text/html' },
      signal: AbortSignal.timeout(8000)
    });
    if (!q.ok) throw new Error('TCMB ' + q.status);
    const h = (await q.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const rows = [...h.matchAll(/(0[1-9]|1[0-2])-(20\d{2})\s+(-?\d{1,3}\.\d{1,2})\s+(-?\d{1,2}\.\d{1,2})/g)]
      .map(m => ({ period: m[1] + '-' + m[2], key: Number(m[2]) * 100 + Number(m[1]), annual: Number(m[3]), monthly: Number(m[4]) }));
    if (!rows.length) throw new Error('no rows found, page layout may have changed');
    const latest = rows.reduce((a, b) => (b.key > a.key ? b : a));
    if (!(latest.annual > -50 && latest.annual < 1000)) throw new Error('implausible annual ' + latest.annual);
    if (!(latest.monthly > -10 && latest.monthly < 25)) throw new Error('implausible monthly ' + latest.monthly + ' (columns swapped?)');
    // The index is optional; TUIK publishes on a 2025=100 base from 2026, so only trust an explicit statement.
    const ix = h.match(/general CPI index[^0-9]{0,80}(?:was|is)?\s*([0-9]{2,6}(?:\.[0-9]+)?)/i);
    const index = ix && Number(ix[1]) > 0 ? Number(ix[1]) : null;
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=21600');
    res.status(200).json({ period: latest.period, annual: latest.annual, monthly: latest.monthly, index });
  } catch (e) {
    console.error('[inflation]', e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'CPI unavailable' });
  }
};
