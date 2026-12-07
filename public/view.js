const id = location.pathname.split('/')[2] || '';
const hk = location.hash.slice(1);
history.replaceState(null, '', location.pathname);

const gone = (t, p) => {
  $('#pwb').hidden = true; $('#app').hidden = true; $('#wm').hidden = true;
  if (t) { $('#gt').textContent = t; $('#gp').textContent = p || ''; }
  $('#gone').hidden = false;
};

const askPw = (wrong) => new Promise((res) => {
  $('#pwb').hidden = false;
  $('#pwe').hidden = !wrong;
  if (wrong) { $('#pwb').classList.remove('shake'); void $('#pwb').offsetWidth; $('#pwb').classList.add('shake'); }
  $('#pwi').value = ''; $('#pwi').focus();
  $('#pf').onsubmit = (e) => { e.preventDefault(); res($('#pwi').value); };
});

const loadScript = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });

let LABEL = '';
const stamp = (ctx, w, h) => {
  ctx.save();
  ctx.globalAlpha = 0.09; ctx.fillStyle = '#888'; ctx.font = `${Math.max(14, w / 38)}px sans-serif`;
  ctx.rotate(-0.42);
  const t = 'Confidential' + (LABEL ? ' · ' + LABEL : '');
  const step = ctx.measureText(t).width + 60;
  for (let y = -h; y < h * 1.5; y += 90) for (let x = -w; x < w * 1.5; x += step) ctx.fillText(t, x + ((y / 90) % 2) * 80, y);
  ctx.restore();
};
const mk = (w, h) => {
  const c = document.createElement('canvas'), d = devicePixelRatio || 1;
  c.width = Math.round(w * d); c.height = Math.round(h * d);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const x = c.getContext('2d'); x.scale(d, d);
  $('#cv').append(c);
  return [c, x, d];
};

async function render(head, data) {
  const W = Math.min($('#cv').clientWidth || 600, 900);
  if (head.t === 'text/plain') {
    const txt = D.decode(data), f = '16px -apple-system,Segoe UI,sans-serif', pad = 22, lh = 25;
    const m = document.createElement('canvas').getContext('2d'); m.font = f;
    const lines = [];
    txt.split('\n').forEach((para) => {
      let l = '';
      para.split(' ').forEach((wd) => { const n = l ? l + ' ' + wd : wd; if (m.measureText(n).width > W - pad * 2 && l) { lines.push(l); l = wd; } else l = n; });
      lines.push(l);
    });
    const H = Math.max(120, lines.length * lh + pad * 2);
    const [, x] = mk(W, H);
    x.fillStyle = '#111'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#eee'; x.font = f; x.textBaseline = 'top';
    lines.forEach((l, i) => x.fillText(l, pad, pad + i * lh));
    stamp(x, W, H);
  } else if (head.t === 'application/pdf') {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    const wk = await (await fetch('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js')).text();
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([wk], { type: 'text/javascript' }));
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i), v = pg.getViewport({ scale: 1 }), s = W / v.width;
      const [c, x, d] = mk(W, v.height * s);
      await pg.render({ canvasContext: x, viewport: pg.getViewport({ scale: s * d }), transform: [1 / d, 0, 0, 1 / d, 0, 0] }).promise;
      stamp(x, W, v.height * s);
    }
  } else {
    const b = await createImageBitmap(new Blob([data], { type: head.t }));
    const H = b.height * (W / b.width), [, x] = mk(W, H);
    x.drawImage(b, 0, 0, W, H);
    stamp(x, W, H);
  }
}

function start(exp) {
  const total = exp - Date.now();
  const tick = () => {
    const left = exp - Date.now();
    if (left <= 0) return gone('This link has expired', 'The viewing time is over.');
    const s = Math.ceil(left / 1000), h = Math.floor(s / 3600), mn = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), sc = String(s % 60).padStart(2, '0');
    $('#tm').textContent = (h ? h + ':' : '') + mn + ':' + sc;
    $('#rg').style.strokeDashoffset = 113 * (1 - left / total);
    $('#wm div').textContent = (`Confidential${LABEL ? ' · ' + LABEL : ''} · ${new Date().toLocaleString()} — `).repeat(90);
    setTimeout(tick, 1000);
  };
  tick();
}

/* protections */
['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && ['p', 's', 'c', 'a', 'u'].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key === 'PrintScreen') { navigator.clipboard?.writeText('').catch(() => {}); $('#cv').classList.add('bl'); }
});
const blur = () => $('#cv').classList.add('bl'), focus = () => { if (document.hasFocus() && !document.hidden) $('#cv').classList.remove('bl'); };
window.addEventListener('blur', blur); window.addEventListener('focus', focus);
document.addEventListener('visibilitychange', () => document.hidden ? blur() : focus());

(async () => {
  let m;
  try { const r = await fetch('/api/meta/' + id); if (!r.ok) throw 0; m = await r.json(); } catch { return gone(); }
  let k;
  try { k = unb64(hk); if (k.length !== 32) throw 0; } catch { return gone('This link is incomplete', 'Please open the full link you were sent.'); }
  const vf = unb64(m.vf), salt = vf.slice(0, 16);
  let key, wrong = false;
  for (;;) {
    const pw = m.pw ? await askPw(wrong) : '';
    try { key = await mkKey(k, pw, salt); await dec(key, vf.slice(16)); break; }
    catch { if (!m.pw) return gone('This link is invalid', 'The key does not match.'); wrong = true; }
  }
  $('#pwb').hidden = true;
  try {
    const r = await fetch('/api/blob/' + id);
    if (!r.ok) return gone();
    const plain = new Uint8Array(await dec(key, await r.arrayBuffer()));
    const hl = new DataView(plain.buffer).getUint32(0);
    const head = JSON.parse(D.decode(plain.slice(4, 4 + hl)));
    LABEL = head.l || '';
    $('#app').hidden = false; $('#wm').hidden = false;
    await render(head, plain.slice(4 + hl));
    start(m.exp);
  } catch { gone('Could not open this link', 'Something went wrong while decrypting.'); }
})();
