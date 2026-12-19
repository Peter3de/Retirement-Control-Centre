// Encrypted blob store (Upstash Redis). The server never sees plaintext or the passphrase.
// syncKey: lookup key derived client-side from Sync ID + passphrase (not guessable from the ID alone).
// writeToken: also derived client-side; only its SHA-256 is stored, and every later write must present it.
// version: optimistic concurrency, finished with an atomic compare-and-set so two devices saving at once cannot both win.
const crypto = require('crypto');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const HEX64 = /^[a-f0-9]{64}$/;
const MAX_BYTES = 150000;
const WRITES_PER_HOUR = 300; // per connection; auto-save fires about 1.5 s after each change
const send = (res, status, body) => { res.setHeader('Cache-Control', 'no-store'); return res.status(status).json(body); };

// Set KEYS[1] to ARGV[3] only if it still holds exactly ARGV[2] (ARGV[1] = '1') or is still empty (ARGV[1] = '0').
const CAS = "local cur = redis.call('GET', KEYS[1]) " +
  "if ARGV[1] == '0' then if cur then return 0 end elseif cur ~= ARGV[2] then return 0 end " +
  "redis.call('SET', KEYS[1], ARGV[3]) return 1";
// Fixed-window counter: the first hit starts the window.
const RATE = "local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c";

module.exports = async function (req, res) {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return send(res, 503, { error: 'Cloud storage variables were not found in Vercel.' });
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  // One Redis command over Upstash's REST API. Any HTTP or Redis error throws, so it is never mistaken for "no data".
  const redis = async (...cmd) => {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
    let d = null;
    try { d = await r.json(); } catch (e) {}
    if (!r.ok || !d || d.error) throw new Error('Upstash ' + r.status + ' on ' + cmd[0] + ': ' + ((d && d.error) || 'unreadable response'));
    return d.result;
  };
  const parse = raw => {
    if (raw === null || raw === undefined) return null;
    try { return JSON.parse(raw); } catch (e) { throw new Error('Stored record is not valid JSON'); }
  };
  try {
    if (req.method === 'GET') {
      const k = String(req.query.key || '');
      if (!HEX64.test(k)) return send(res, 400, { error: 'Invalid sync key.' });
      const rec = parse(await redis('GET', 'rcc:' + k));
      if (!rec) return send(res, 404, { error: 'No cloud data found.' });
      return send(res, 200, { payload: rec.payload, updatedAt: rec.updatedAt, version: rec.version || 0 });
    }
    if (req.method === 'PUT') {
      let b;
      try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}; } catch (e) { return send(res, 400, { error: 'Invalid request body.' }); }
      const k = String(b.syncKey || ''), wt = String(b.writeToken || '');
      const p = b.payload;
      if (!HEX64.test(k) || !HEX64.test(wt) || !p || typeof p.iv !== 'string' || typeof p.ciphertext !== 'string')
        return send(res, 400, { error: 'Invalid encrypted payload.' });
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
      const writes = Number(await redis('EVAL', RATE, '1', 'rcc-rl:' + sha(ip).slice(0, 32), '3600'));
      if (writes > WRITES_PER_HOUR) return send(res, 429, { error: 'Too many cloud saves from this connection. Try again in an hour.' });
      const raw = await redis('GET', 'rcc:' + k), existing = parse(raw), tokenHash = sha(wt);
      if (existing && existing.tokenHash) {
        const a = Buffer.from(existing.tokenHash), c = Buffer.from(tokenHash);
        if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return send(res, 403, { error: 'Write not permitted for this sync key.' });
      }
      const current = existing ? existing.version || 0 : 0;
      if ((Number(b.baseVersion) || 0) !== current)
        return send(res, 409, { error: 'Cloud data changed on another device.', version: current, updatedAt: existing && existing.updatedAt });
      const updatedAt = new Date().toISOString(), version = current + 1;
      const v = JSON.stringify({ payload: { iv: p.iv, ciphertext: p.ciphertext }, updatedAt, version, tokenHash: (existing && existing.tokenHash) || tokenHash });
      if (Buffer.byteLength(v) > MAX_BYTES) return send(res, 413, { error: 'Sync data is too large.' });
      const won = Number(await redis('EVAL', CAS, '1', 'rcc:' + k, raw == null ? '0' : '1', raw == null ? '' : raw, v));
      if (won !== 1) { // another device saved between our read and our write
        const now = parse(await redis('GET', 'rcc:' + k));
        return send(res, 409, { error: 'Cloud data changed on another device.', version: now ? now.version || 0 : 0, updatedAt: now && now.updatedAt });
      }
      return send(res, 200, { ok: true, updatedAt, version });
    }
    res.setHeader('Allow', 'GET, PUT');
    return send(res, 405, { error: 'Method not allowed.' });
  } catch (e) {
    console.error('[sync]', req.method, e && e.message);
    return send(res, 500, { error: 'Cloud sync failed.' });
  }
};
