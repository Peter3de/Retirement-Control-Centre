// TCMB indicative rates. Returns the mid of ForexBuying/ForexSelling (neutral for valuing holdings).
module.exports = async function handler(req, res) {
  try {
    const q = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', { signal: AbortSignal.timeout(8000) });
    if (!q.ok) throw new Error('TCMB ' + q.status);
    const x = await q.text();
    const tag = (block, name) => Number(block && (block.match(new RegExp('<' + name + '>([^<]+)</' + name + '>')) || [])[1]);
    const get = code => {
      // NOTE: backslashes must be doubled inside a string literal ('\\s' not '\s')
      const block = (x.match(new RegExp('<Currency[^>]*CurrencyCode="' + code + '"[\\s\\S]*?</Currency>')) || [])[0];
      const buy = tag(block, 'ForexBuying'), sell = tag(block, 'ForexSelling');
      const v = buy > 0 && sell > 0 ? (buy + sell) / 2 : (sell > 0 ? sell : buy);
      return Math.round(v * 10000) / 10000;
    };
    const d = { AUD: get('AUD'), USD: get('USD'), EUR: get('EUR') };
    if (Object.values(d).some(v => !(v > 0 && v < 10000))) throw new Error('unparseable');
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({ ...d, date: (x.match(/\sDate="([^"]+)"/) || [])[1] || '' });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'rates unavailable' });
  }
};
