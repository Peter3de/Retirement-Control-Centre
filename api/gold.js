module.exports = async function handler(req, res) {
  try {
    const q = await fetch('https://api.goldprice.dev/v1/prices?symbol=XAU-USD-SPOT', { signal: AbortSignal.timeout(8000) });
    if (!q.ok) throw new Error('upstream ' + q.status);
    const d = await q.json(), i = d.symbols && d.symbols[0], price = Number(i && i.price);
    if (!(price > 100 && price < 100000)) throw new Error('implausible price');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
    res.status(200).json({ price, computedAt: i.computed_at || '', delayedMinutes: d.delayed_minutes || 0 });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Gold price unavailable' });
  }
};
