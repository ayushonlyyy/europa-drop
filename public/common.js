const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const E = new TextEncoder(), D = new TextDecoder();
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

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

/* ---- theme ---- */
const root = document.documentElement;
try { root.dataset.theme = localStorage.getItem('t') || 'dark'; } catch { root.dataset.theme = 'dark'; }

/* ---- header / footer ---- */
$('#hd').innerHTML = '<a href="/" class="logo"><img src="/logo.png" alt="Europa Drop"></a><button id="th" aria-label="Toggle theme">◐</button>';
$('#th').onclick = () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = t;
  try { localStorage.setItem('t', t); } catch {}
};
$('#ft').innerHTML = 'Powered by <a href="https://ai.europacrest.workers.dev/" target="_blank" rel="noopener">Europa AI</a> · by <a href="https://app.europacrest.workers.dev" target="_blank" rel="noopener">Europa Crest</a>';

/* ---- Europa AI ---- */
async function ai(mode, text) {
  try {
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, text }) });
    return await r.json();
  } catch { return { e: 1 }; }
}
document.body.insertAdjacentHTML('beforeend',
  `<button id="ab" aria-label="Ask Europa AI"><img src="/logo-icon.png" alt=""></button>
   <div id="ap"><header><img src="/logo-icon.png" alt=""><div>Ask Europa AI<small>Help with Europa Drop</small></div></header>
   <div id="am"><div class="msg a">Hi! 👋 Ask me anything about sharing files with Europa Drop.</div></div>
   <form><input type="text" id="aq" maxlength="300" placeholder="Type your question…" autocomplete="off"><button class="btn">Send</button></form></div>`);
$('#ab').onclick = () => { $('#ap').classList.toggle('o'); setTimeout(() => $('#aq').focus(), 300); };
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
