const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const E = new TextEncoder(), D = new TextDecoder();
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const vib = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- crypto: key = random fragment key (+ optional password) ---- */
async function mkKey(k, pw, salt) {
  let m = k;
  if (pw) {
    const b = await crypto.subtle.importKey('raw', E.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const p = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, b, 256));
    m = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...k, ...p])));
  }
  return crypto.subtle.importKey('raw', m, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function enc(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const o = new Uint8Array(12 + c.length);
  o.set(iv); o.set(c, 12);
  return o;
}
async function dec(key, d) {
  d = new Uint8Array(d);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12));
}

/* ---- theme (remembered) ---- */
const root = document.documentElement;
if (!root.dataset.theme) root.dataset.theme = 'dark';
const meta = document.querySelector('meta[name=theme-color]');
const paint = () => meta && (meta.content = root.dataset.theme === 'dark' ? '#000000' : '#f6f7f9');
paint();

/* ---- header / footer ---- */
$('#hd').innerHTML = '<a href="/" class="hl"><img class="lgd" src="/logo.png" alt="Europa Drop"><img class="lgl" src="/logo-light.png" alt=""></a><div class="hr"><button id="ins" class="ib" hidden>Install</button><button id="th" class="ib" aria-label="Toggle theme">◐</button></div>';
$('#th').onclick = () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = t; paint();
  try { localStorage.setItem('t', t); } catch {}
};
$('#ft').innerHTML = 'Powered by <a href="https://ai.europacrest.workers.dev/" target="_blank" rel="noopener">Europa AI</a> · by <a href="https://app.europacrest.workers.dev" target="_blank" rel="noopener">Europa Crest</a>';

/* ---- splash: once per session, min ~1.2s ---- */
const sp = $('#sp');
if (sp) {
  const done = () => setTimeout(() => {
    sp.classList.add('x');
    try { sessionStorage.setItem('sp', '1'); } catch {}
    setTimeout(() => sp.remove(), 700);
  }, Math.max(0, 1200 - performance.now()));
  document.readyState === 'complete' ? done() : addEventListener('load', done);
}

/* ---- page transitions ---- */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || a.target || a.origin !== location.origin || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  document.body.classList.add('out');
  setTimeout(() => (location.href = a.href), 220);
});
addEventListener('pageshow', () => document.body.classList.remove('out'));

/* ---- PWA ---- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
let dp;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); dp = e; $('#ins').hidden = false; });
$('#ins').onclick = async () => { if (!dp) return; dp.prompt(); await dp.userChoice.catch(() => {}); dp = null; $('#ins').hidden = true; };
addEventListener('appinstalled', () => { $('#ins').hidden = true; });

/* ---- Europa AI ---- */
async function ai(mode, text) {
  try {
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, text }) });
    return await r.json();
  } catch { return { e: 1 }; }
}
const FB = "this.onerror=null;this.src='/logo-icon.png'";
document.body.insertAdjacentHTML('beforeend',
  `<div id="abw"><button id="ab" aria-label="Ask Europa AI"><img src="/ai-logo.png" alt="" draggable="false" onerror="${FB}"></button></div>
   <div id="ap"><header><img src="/ai-logo.png" alt="" onerror="${FB}"><div>Ask Europa AI<small>Help with Europa Drop</small></div></header>
   <div id="am"><div class="msg a">Hi! 👋 Ask me anything about sharing files with Europa Drop.</div></div>
   <form><input type="text" id="aq" maxlength="300" placeholder="Type your question…" autocomplete="off"><button class="btn">Send</button></form></div>`);

/* draggable AI button: tap = chat, drag = move, snaps to nearest edge */
(() => {
  const w = $('#abw'), ap = $('#ap'), S = 60, M = 12;
  let x, y, side = 'r', yf = null, sx, sy, ox, oy, down = false, moved = false;
  try { const p = JSON.parse(localStorage.getItem('ab')); if (p) { side = p.s === 'l' ? 'l' : 'r'; yf = +p.y; } } catch {}
  const put = () => { w.style.transform = `translate(${x}px,${y}px)`; };
  const home = () => {
    x = side === 'l' ? M : innerWidth - S - M;
    y = Math.min(innerHeight - S - 8, Math.max(8, yf == null ? innerHeight - S - 24 : yf * innerHeight));
    put();
  };
  home();
  addEventListener('resize', () => { w.classList.add('sn'); home(); });
  w.addEventListener('pointerdown', (e) => { down = true; moved = false; sx = e.clientX; sy = e.clientY; ox = x; oy = y; try { w.setPointerCapture(e.pointerId); } catch {} });
  w.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved) {
      if (Math.hypot(dx, dy) < 8) return;
      moved = true; w.classList.remove('sn'); w.classList.add('dg'); ap.classList.remove('o');
    }
    x = Math.min(innerWidth - S, Math.max(0, ox + dx));
    y = Math.min(innerHeight - S - 8, Math.max(8, oy + dy));
    put();
  });
  const up = () => {
    if (!down) return;
    down = false; w.classList.remove('dg');
    if (!moved) return;
    side = x + S / 2 < innerWidth / 2 ? 'l' : 'r'; yf = y / innerHeight;
    w.classList.add('sn'); home();
    try { localStorage.setItem('ab', JSON.stringify({ s: side, y: +yf.toFixed(4) })); } catch {}
  };
  w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
  $('#ab').addEventListener('click', () => {
    if (moved) { moved = false; return; }
    if (!ap.classList.contains('o')) {
      const pw = Math.min(370, innerWidth - 32), ph = ap.offsetHeight, above = y > innerHeight / 2;
      const px = Math.min(innerWidth - pw - 16, Math.max(16, side === 'l' ? x : x + S - pw));
      const py = Math.max(8, Math.min(innerHeight - ph - 8, above ? y - ph - 12 : y + S + 12));
      Object.assign(ap.style, { left: px + 'px', top: py + 'px', right: 'auto', bottom: 'auto', transformOrigin: (above ? 'bottom ' : 'top ') + (side === 'l' ? 'left' : 'right') });
      setTimeout(() => $('#aq').focus(), 300);
    }
    ap.classList.toggle('o');
  });
})();

/* no long-press menu / selection / drag (inputs excepted) */
['contextmenu', 'dragstart', 'selectstart'].forEach((n) => document.addEventListener(n, (e) => { if (!(e.target.closest && e.target.closest('input,textarea'))) e.preventDefault(); }));

/* press ripple */
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('.btn,.chips button,.tabs button,.ib,.x');
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), s = document.createElement('span');
  s.className = 'rp'; s.style.left = e.clientX - r.left + 'px'; s.style.top = e.clientY - r.top + 'px';
  b.append(s); s.onanimationend = () => s.remove();
});

$('#ap form').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('#aq').value.trim();
  if (!q) return;
  $('#aq').value = '';
  const am = $('#am');
  const add = (c, t) => { const d = document.createElement('div'); d.className = 'msg ' + c; d.textContent = t; am.append(d); am.scrollTop = am.scrollHeight; return d; };
  add('u', q);
  const w = add('a t', ''); w.innerHTML = '<i></i><i></i><i></i>';
  const r = await ai('help', q);
  w.className = 'msg a'; w.textContent = r.reply || 'Sorry, I could not answer right now. Please try again.';
  am.scrollTop = am.scrollHeight;
};
