// TCMB indicative rates. Returns the mid of ForexBuying/ForexSelling (neutral for valuing holdings).
// If a currency is missing from TCMB's file, the others are still returned and the missing one is null.
const UA = 'Mozilla/5.0 (compatible; RetirementControlCentre/5.5)';
module.exports = async function handler(req, res) {
  try {
    const q = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', { headers: { 'User-Agent': UA, Accept: 'application/xml,text/xml' }, signal: AbortSignal.timeout(8000) });
    if (!q.ok) throw new Error('TCMB ' + q.status);
    const x = await q.text();
    const tag = (block, name) => Number(block && (block.match(new RegExp('<' + name + '>([^<]+)</' + name + '>')) || [])[1]);
    const get = code => {
      // [^] matches any character including newlines, so no escaped backslashes are needed in this string
      const block = (x.match(new RegExp('<Currency[^>]*CurrencyCode="' + code + '"[^]*?</Currency>')) || [])[0];
      const buy = tag(block, 'ForexBuying'), sell = tag(block, 'ForexSelling');
      const v = buy > 0 && sell > 0 ? (buy + sell) / 2 : (sell > 0 ? sell : buy);
      return v > 0 && v < 10000 ? Math.round(v * 10000) / 10000 : null;
    };
    const d = { AUD: get('AUD'), USD: get('USD'), EUR: get('EUR') };
    const missing = Object.keys(d).filter(c => d[c] === null);
    if (missing.length === Object.keys(d).length) throw new Error('no currency could be parsed');
    if (missing.length) console.warn('[rates] missing from TCMB file:', missing.join(', '));
    res.setHeader('Cache-Control', missing.length ? 's-maxage=300, stale-while-revalidate=600' : 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({ ...d, date: (x.match(/\sDate="([^"]+)"/) || [])[1] || '', missing });
  } catch (e) {
    console.error('[rates]', e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'rates unavailable' });
  }
};
