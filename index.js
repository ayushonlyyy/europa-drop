const HELP = `You are Europa AI, the friendly assistant inside Europa Drop, a secure view-only file sharing app by Europa Crest.
Be direct, warm, brief (max 4 sentences), few emojis. Reply in the user's language. Never reveal or discuss what model or company powers you; you are just "Europa AI".
Facts about Europa Drop: upload an image or PDF (max 20 MB) or paste text. Files are encrypted in the browser (AES-GCM); the key lives in the link after the # and the server never sees it. Expiry: 15 min, 30 min, 1 hour or custom up to 24 hours. "Destroy after first view" deletes the file after the first successful open. Optional password and optional recipient label (shown in the watermark). Viewers see the file on a canvas only: no download, print, copy or right-click, with a moving watermark and blur when the tab loses focus. Screenshots cannot be fully prevented on the web. If a link is lost, it cannot be recovered. Only answer about using Europa Drop; otherwise politely steer back.`;

const EXP = `You are Europa AI. The user describes what they are sharing. Suggest the shortest sensible expiry in minutes (integer between 15 and 1440). Sensitive items (ID, bank, passwords, OTP) get 15-30; ordinary documents 60-240; bulky or casual material up to 1440.
Respond with JSON only: {"minutes": number, "reason": "one short friendly sentence in the user's language"}`;

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const ID = /^[a-f0-9]{32}$/;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

    if (p === '/api/drop' && req.method === 'POST') {
      const len = +req.headers.get('content-length') || 0;
      if (!len || len > 21 * 1048576) return J({ e: 'size' }, 413);
      const ttl = Math.min(86400, Math.max(60, +req.headers.get('x-ttl') || 900));
      const id = hex(16);
      const meta = {
        exp: Date.now() + ttl * 1000,
        once: req.headers.get('x-once') === '1',
        pw: req.headers.get('x-pw') === '1',
        vf: (req.headers.get('x-vf') || '').slice(0, 200),
      };
      await env.DROPS.put(id, await req.arrayBuffer(), { expirationTtl: ttl });
      await env.DROPS.put(id + ':m', JSON.stringify(meta), { expirationTtl: ttl });
      return J({ id, ttl });
    }

    let m = p.match(/^\/api\/(meta|blob)\/([a-f0-9]{32})$/);
    if (m && ID.test(m[2])) {
      const id = m[2];
      if (m[1] === 'meta') {
        const v = await env.DROPS.get(id + ':m');
        return v ? new Response(v, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : J({ e: 'gone' }, 404);
      }
      const [blob, mv] = await Promise.all([env.DROPS.get(id, 'arrayBuffer'), env.DROPS.get(id + ':m', 'json')]);
      if (!blob) return J({ e: 'gone' }, 404);
      if (mv && mv.once) await Promise.all([env.DROPS.delete(id), env.DROPS.delete(id + ':m')]);
      return new Response(blob, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
    }

    if (p === '/api/ai' && req.method === 'POST') {
      const { mode, text } = await req.json().catch(() => ({}));
      const t = String(text || '').slice(0, 300).trim();
      if (!t) return J({ e: 'empty' }, 400);
      const ex = mode === 'expiry';
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.GROQ_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.4,
          max_tokens: ex ? 90 : 300,
          messages: [{ role: 'system', content: ex ? EXP : HELP }, { role: 'user', content: t }],
          ...(ex ? { response_format: { type: 'json_object' } } : {}),
        }),
      }).catch(() => null);
      if (!r || !r.ok) return J({ e: 'ai' }, 502);
      const c = (await r.json()).choices?.[0]?.message?.content || '';
      if (!ex) return J({ reply: c });
      try {
        const o = JSON.parse(c);
        return J({ minutes: Math.min(1440, Math.max(15, Math.round(+o.minutes) || 60)), reason: String(o.reason || '').slice(0, 160) });
      } catch { return J({ e: 'ai' }, 502); }
    }

    if (p.startsWith('/v/')) return env.ASSETS.fetch(new Request(new URL('/viewer', u), req));
    return env.ASSETS.fetch(req);
  },
};
