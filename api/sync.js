// Encrypted blob store (Upstash Redis). The server never sees plaintext or the passphrase.
//  - syncKey    : lookup key derived client-side from Sync ID + passphrase (not guessable from the ID alone)
//  - writeToken : also derived client-side; only its SHA-256 is stored, and every later write must present it
//  - version    : optimistic concurrency. A write based on an out-of-date version is rejected with 409.
const crypto = require('crypto');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const HEX64 = /^[a-f0-9]{64}$/;
const send = (res, status, body) => { res.setHeader('Cache-Control', 'no-store'); return res.status(status).json(body); };

module.exports = async function (req, res) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return send(res, 503, { error: 'Cloud storage variables were not found in Vercel.' });
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const read = async k => {
    const r = await fetch(url + '/get/rcc:' + k, { headers, signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    return d.result ? JSON.parse(d.result) : null;
  };
  try {
    if (req.method === 'GET') {
      const k = String(req.query.key || '');
      if (!HEX64.test(k)) return send(res, 400, { error: 'Invalid sync key.' });
      const rec = await read(k);
      if (!rec) return send(res, 404, { error: 'No cloud data found.' });
      return send(res, 200, { payload: rec.payload, updatedAt: rec.updatedAt, version: rec.version || 0 });
    }
    if (req.method === 'PUT') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const k = String(b.syncKey || ''), wt = String(b.writeToken || '');
      const p = b.payload;
      if (!HEX64.test(k) || !HEX64.test(wt) || !p || typeof p.iv !== 'string' || typeof p.ciphertext !== 'string')
        return send(res, 400, { error: 'Invalid encrypted payload.' });
      const existing = await read(k);
      const tokenHash = sha(wt);
      if (existing && existing.tokenHash) {
        const a = Buffer.from(existing.tokenHash), c = Buffer.from(tokenHash);
        if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return send(res, 403, { error: 'Write not permitted for this sync key.' });
      }
      const current = existing ? existing.version || 0 : 0;
      if ((Number(b.baseVersion) || 0) !== current)
        return send(res, 409, { error: 'Cloud data changed on another device.', version: current, updatedAt: existing && existing.updatedAt });
      const updatedAt = new Date().toISOString(), version = current + 1;
      const v = JSON.stringify({ payload: { iv: p.iv, ciphertext: p.ciphertext }, updatedAt, version, tokenHash: existing && existing.tokenHash || tokenHash });
      if (Buffer.byteLength(v) > 150000) return send(res, 413, { error: 'Sync data is too large.' });
      const r = await fetch(url + '/set/rcc:' + k, { method: 'POST', headers, body: v, signal: AbortSignal.timeout(8000) });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      return send(res, 200, { ok: true, updatedAt, version });
    }
    res.setHeader('Allow', 'GET, PUT');
    return send(res, 405, { error: 'Method not allowed.' });
  } catch (e) {
    return send(res, 500, { error: 'Cloud sync failed.' });
  }
};
