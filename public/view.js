const id = location.pathname.split('/')[2] || '';
const hk = location.hash.slice(1);
history.replaceState(null, '', location.pathname);

const ICON = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  used: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  link: '<path d="M10 14a4 4 0 005.7 0l2.6-2.6a4 4 0 00-5.7-5.7L11.5 6.8M14 10a4 4 0 00-5.7 0l-2.6 2.6a4 4 0 005.7 5.7l1.1-1.1"/>',
};
const show = (...a) => {
  ['sk', 'gate', 'pwb', 'gone', 'app'].forEach((i) => ($('#' + i).hidden = !a.includes(i)));
  $('#wm').hidden = !a.includes('app');
};
const state = (k, t, p, b) => {
  show('gone');
  $('#gone').dataset.k = k; $('#gi').innerHTML = ICON[k];
  $('#gt').textContent = t; $('#gp').textContent = p || '';
  const g = $('#gb'); g.hidden = !b; g.textContent = b || '';
  $('#gh').hidden = !!b;
  return new Promise((r) => (g.onclick = r));
};
const expired = () => state('clock', 'Link expired', 'It timed out or was already used. Please ask the sender for a new link.');

const askPw = () => new Promise((res) => {
  show('pwb'); $('#pwi').value = ''; $('#pwi').focus();
  $('#pf').onsubmit = (e) => { e.preventDefault(); if ($('#pwi').value) res($('#pwi').value); };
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
      const [, x, d] = mk(W, v.height * s);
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
  const total = exp - Date.now(), cd = $('#cd');
  let last = -1, hot = false;
  const end = async () => {
    $('#cv').classList.add('fd'); $('#wm').hidden = true;
    vib([200, 80, 200]);
    await sleep(1300);
    $('#cv').innerHTML = '';
    expired();
  };
  const tick = () => {
    const left = exp - Date.now();
    if (left <= 0) return end();
    const s = Math.ceil(left / 1000);
    if (s !== last) {
      last = s;
      const h = Math.floor(s / 3600), mn = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), sc = String(s % 60).padStart(2, '0');
      $('#tm').textContent = (h ? h + ':' : '') + mn + ':' + sc;
      $('#wm div').textContent = (`Confidential${LABEL ? ' · ' + LABEL : ''} · ${new Date().toLocaleString()} — `).repeat(90);
    }
    $('#rg').style.strokeDashoffset = 176 * (1 - left / total);
    if (left <= 10000 && !hot) { hot = true; cd.classList.add('hot'); }
    if (hot && s !== tick.v) { tick.v = s; vib(15); }
    setTimeout(tick, hot ? 250 : 1000);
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
addEventListener('blur', blur); addEventListener('focus', focus);
document.addEventListener('visibilitychange', () => (document.hidden ? blur() : focus()));

(async () => {
  show('sk');
  let used = false;
  try { used = !!sessionStorage.getItem('u' + id); } catch {}
  if (used) return state('used', 'Link already used', 'This one-time link was opened and has been destroyed. Ask the sender for a new one.');
  let m;
  try { const r = await fetch('/api/meta/' + id); if (!r.ok) throw 0; m = await r.json(); } catch { return expired(); }
  let k;
  try { k = unb64(hk); if (k.length !== 32) throw 0; } catch { return state('link', 'Link is incomplete', 'Please open the full link exactly as it was sent to you.'); }
  const vf = unb64(m.vf), salt = vf.slice(0, 16);

  show('gate');
  $('#gn').textContent = m.once ? 'This file can be opened only once and is destroyed right after you view it.' : 'View-only. Download, print and copy are disabled.';
  $('#open').onclick = async () => {
    $('#open').disabled = true;
    let key;
    for (;;) {
      const pw = m.pw ? await askPw() : '';
      try { key = await mkKey(k, pw, salt); await dec(key, vf.slice(16)); break; }
      catch {
        if (!m.pw) return state('link', 'Link is invalid', 'The key in this link does not match the file.');
        vib([60, 40, 60]);
        await state('lock', 'Wrong password', 'That password didn’t unlock the file. Your link is still safe, so you can try again.', 'Try again');
      }
    }
    show('sk', 'app'); $('#cv').classList.add('ld');
    try {
      const r = await fetch('/api/blob/' + id);
      if (!r.ok) return expired();
      if (m.once) try { sessionStorage.setItem('u' + id, '1'); } catch {}
      const plain = new Uint8Array(await dec(key, await r.arrayBuffer()));
      const hl = new DataView(plain.buffer).getUint32(0);
      const head = JSON.parse(D.decode(plain.slice(4, 4 + hl)));
      LABEL = head.l || '';
      await render(head, plain.slice(4 + hl));
      $('#cv').classList.remove('ld'); show('app');
      start(m.exp);
    } catch { state('link', 'Could not open this file', 'Something went wrong while decrypting it.'); }
  };
})();
