import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
async function authed(req, env) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer (.+)$/i);
  if (!m || !env.FIREBASE_PROJECT_ID) return false;
  try {
    const { payload } = await jwtVerify(m[1], JWKS, { issuer: 'https://securetoken.google.com/' + env.FIREBASE_PROJECT_ID, audience: env.FIREBASE_PROJECT_ID, algorithms: ['RS256'] });
    return !!payload.sub;
  } catch (e) { console.log('auth invalid:', String(e).slice(0, 100)); return false; }
}

const HELP = `You are Europa AI, the friendly assistant inside Europa Drop, a secure view-only file sharing app by Europa Crest.
Be direct, warm, brief (max 4 sentences), few emojis. Reply ONLY in English or Hinglish (Hindi written in Latin script), matching the user's language. Never use any other language. Never reveal or discuss what model or company powers you; you are just "Europa AI".
Facts about Europa Drop: upload an image or PDF (max 20 MB) or paste text. Files are encrypted in the browser (AES-GCM); the key lives in the link after the # and the server never sees it. Expiry: 15 min, 30 min, 1 hour or custom up to 24 hours. "Destroy after first view" deletes the file after the first successful open. Optional password and optional recipient label (shown in the watermark). Viewers see the file on a canvas only: no download, print, copy or right-click, with a moving watermark and blur when the tab loses focus. Screenshots cannot be fully prevented on the web. If a link is lost, it cannot be recovered. Only answer about using Europa Drop; otherwise politely steer back.`;

const EXP = `Suggest ONE minimal expiry for sharing the described file. Prefer the shortest safe time. Sensitive (Aadhaar, PAN, ID proof, bank, OTP, passport) = 5-15 min. Normal documents = 30-60 min. Never exceed 60 min unless the user says so. No explanation.
Respond with JSON only: {"minutes": <number>}`;

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const ID = /^[a-f0-9]{32}$/;
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmacKey = (env) => crypto.subtle.importKey('raw', new TextEncoder().encode(env.RECEIPT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

    if (p === '/api/drop' && req.method === 'POST') {
      const len = +req.headers.get('content-length') || 0;
      if (!len || len > 21 * 1048576) return J({ e: 'size' }, 413);
      const user = await authed(req, env);
      const gk = 'guest:' + (req.headers.get('cf-connecting-ip') || 'unknown');
      let rec = null;
      if (!user) {
        rec = (await env.DROPS.get(gk, 'json')) || { n: 0, t0: Date.now() };
        if (Date.now() - rec.t0 >= 86400000) rec = { n: 0, t0: Date.now() };
        if (rec.n >= 3) return J({ e: 'limit', message: 'Please log in, or try again after 24 hours' }, 429);
      }
      const ttl = Math.min(86400, Math.max(10, +req.headers.get('x-ttl') || 900));
      const id = hex(16);
      const meta = {
        exp: Date.now() + ttl * 1000,
        once: req.headers.get('x-once') === '1',
        pw: req.headers.get('x-pw') === '1',
        vf: (req.headers.get('x-vf') || '').slice(0, 200),
      };
      const kv = Math.max(60, ttl); // KV minimum TTL is 60s; exact expiry is enforced via meta.exp
      await env.DROPS.put(id, await req.arrayBuffer(), { expirationTtl: kv });
      await env.DROPS.put(id + ':m', JSON.stringify(meta), { expirationTtl: kv });
      if (!user) await env.DROPS.put(gk, JSON.stringify({ n: rec.n + 1, t0: rec.t0 }), { expirationTtl: Math.max(60, Math.ceil((rec.t0 + 86400000 - Date.now()) / 1000)) });
      return J({ id, ttl });
    }

    let m = p.match(/^\/api\/(meta|blob)\/([a-f0-9]{32})$/);
    if (m && ID.test(m[2])) {
      const id = m[2];
      if (m[1] === 'meta') {
        const v = await env.DROPS.get(id + ':m');
        if (v && JSON.parse(v).exp <= Date.now()) return J({ e: 'gone' }, 404);
        return v ? new Response(v, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : J({ e: 'gone' }, 404);
      }
      const [blob, mv] = await Promise.all([env.DROPS.get(id, 'arrayBuffer'), env.DROPS.get(id + ':m', 'json')]);
      if (!blob) return J({ e: 'gone' }, 404);
      if (mv && mv.exp <= Date.now()) { await Promise.all([env.DROPS.delete(id), env.DROPS.delete(id + ':m')]); return J({ e: 'gone' }, 404); }
      if (mv && mv.once) await Promise.all([env.DROPS.delete(id), env.DROPS.delete(id + ':m')]);
      return new Response(blob, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
    }

    if (p === '/api/receipt' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const hash = String(b.hash || ''), dropId = String(b.dropId || ''), fileName = String(b.fileName || '').slice(0, 200);
      if (!/^[a-f0-9]{64}$/.test(hash) || !ID.test(dropId) || !fileName) return J({ e: 'bad' }, 400);
      if (!env.RECEIPT_SECRET) { console.error('RECEIPT_SECRET is not set'); return J({ e: 'cfg' }, 500); }
      if (!(await env.DROPS.get(dropId + ':m'))) return J({ e: 'nodrop' }, 404);
      const time = new Date().toISOString();
      const pl = b64u(new TextEncoder().encode(JSON.stringify({ hash, fileName, dropId, time })));
      const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), new TextEncoder().encode(pl));
      return J({ code: pl + '.' + b64u(sig), time });
    }

    if (p === '/api/verify' && req.method === 'POST') {
      const { code, hash } = await req.json().catch(() => ({}));
      const [pl, sg] = String(code || '').trim().split('.');
      if (!pl || !sg) return J({ ok: false, reason: 'invalid' });
      if (!env.RECEIPT_SECRET) { console.error('RECEIPT_SECRET is not set'); return J({ ok: false, reason: 'invalid' }); }
      let d;
      try {
        // subtle.verify compares the signature in constant time
        const good = await crypto.subtle.verify('HMAC', await hmacKey(env), unb64u(sg), new TextEncoder().encode(pl));
        if (!good) return J({ ok: false, reason: 'invalid' });
        d = JSON.parse(new TextDecoder().decode(unb64u(pl)));
      } catch { return J({ ok: false, reason: 'invalid' }); }
      if (d.hash !== String(hash || '').toLowerCase()) return J({ ok: false, reason: 'mismatch' });
      return J({ ok: true, time: d.time, fileName: d.fileName, dropId: d.dropId });
    }

    if (p === '/api/ai' && req.method === 'POST') {
      const { mode, text } = await req.json().catch(() => ({}));
      const t = String(text || '').slice(0, 300).trim();
      if (!t) return J({ e: 'empty' }, 400);
      if (!env.GROQ_API_KEY) { console.error('GROQ_API_KEY is not set'); return J({ e: 'cfg', s: 500 }, 500); }
      const ex = mode === 'expiry';
      const msgs = [{ role: 'system', content: ex ? EXP : HELP }, { role: 'user', content: ex ? t.toLowerCase() : t }];
      let c = '', st = 0;
      for (const model of ['openai/gpt-oss-20b', 'openai/gpt-oss-120b']) {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { authorization: 'Bearer ' + env.GROQ_API_KEY, 'content-type': 'application/json' },
          body: JSON.stringify({ model, messages: msgs, ...(ex ? { temperature: 0 } : {}), reasoning_effort: 'low', max_completion_tokens: 1200 }),
        }).catch((e) => { console.error('groq fetch failed:', String(e)); return null; });
        st = r ? r.status : 0;
        if (!r || !r.ok) { console.error('groq error', model, st, r ? (await r.text()).slice(0, 400) : ''); if (st === 401 || st === 403) break; continue; }
        const ch = (await r.json()).choices?.[0];
        c = (ch?.message?.content || '').trim(); // final answer only, never the reasoning
        if (c) { console.log('groq ok', model); break; }
        console.error('groq empty content', model, ch?.finish_reason);
      }
      if (!c) return J({ e: 'ai', s: st }, 502);
      if (!ex) return J({ reply: c });
      try {
        const o = JSON.parse(c.match(/\{[\s\S]*\}/)[0]);
        return J({ minutes: Math.min(1440, Math.max(1, Math.round(+o.minutes) || 30)) });
      } catch { console.error('groq bad json:', c.slice(0, 200)); return J({ e: 'ai', s: 0 }, 502); }
    }

    if (p.startsWith('/v/')) return env.ASSETS.fetch(new Request(new URL('/viewer', u), req));
    return env.ASSETS.fetch(req);
  },
};
