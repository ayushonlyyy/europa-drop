let tab = 'file', file = null, secs = 900, link = '', pvu = '';
const fmt = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return [h && h + ' h', m && m + ' min', r && r + ' sec'].filter(Boolean).join(' '); };
const MB = (n) => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' MB';
let cur = 1, RC = null, R0 = null;
const loadScript = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const step = (n) => {
  const fw = n >= cur; cur = n;
  $$('.step').forEach((s) => { s.classList.toggle('on', s.id === 's' + n); s.classList.toggle('fw', fw); s.classList.toggle('bk', !fw); });
  $('#pb').style.transform = `scaleX(${n / 3})`; $('#sn').textContent = n;
  scrollTo({ top: 0, behavior: 'smooth' });
};
const err = (i, m) => { const e = $('#e' + i); e.textContent = m; e.hidden = !m; };

/* ---- step 1 ---- */
$$('.tabs button').forEach((b) => b.onclick = () => {
  tab = b.dataset.t; err(1, '');
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('#fb').hidden = tab !== 'file'; $('#tx').hidden = tab !== 'text';
});
function setFile(f) {
  if (!f) return;
  err(1, '');
  if (!/^image\/(png|jpe?g|webp|gif)$|^application\/pdf$/.test(f.type)) return err(1, 'That file type isn’t supported. Please choose an image (PNG, JPG, WebP, GIF) or a PDF.');
  if (f.size > 20 * 1048576) return err(1, `That file is ${MB(f.size)}. The limit is 20 MB, so please pick a smaller one.`);
  file = f;
  $('#nm').textContent = f.name;
  $('#sz').textContent = MB(f.size) + ' · ' + (f.type === 'application/pdf' ? 'PDF' : 'Image');
  if (pvu) URL.revokeObjectURL(pvu);
  const t = $('#tb'); t.innerHTML = '';
  if (f.type.startsWith('image/')) { pvu = URL.createObjectURL(f); const i = new Image(); i.src = pvu; t.append(i); } else t.textContent = 'PDF';
  $('#dz').hidden = true; $('#pv').hidden = false;
}
$('#f').onchange = (e) => setFile(e.target.files[0]);
['dragover', 'dragenter'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.add('dr'); }));
['dragleave', 'drop'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.remove('dr'); }));
$('#dz').addEventListener('drop', (e) => setFile(e.dataTransfer.files[0]));
$('#rm').onclick = () => { file = null; $('#f').value = ''; $('#pv').hidden = true; $('#dz').hidden = false; err(1, ''); };
$('#n1').onclick = () => {
  if (tab === 'file' && !file) return err(1, 'Please choose a file first.');
  if (tab === 'text' && !$('#tx').value.trim()) return err(1, 'Please paste some text first.');
  err(1, ''); step(2);
};

/* ---- step 2 ---- */
const clampS = (s) => Math.min(86400, Math.max(10, Math.round(s) || 10));
const setS = (s, src) => {
  secs = clampS(s);
  $('#sv').textContent = fmt(secs);
  $('#sl').value = Math.min(1440, Math.max(5, Math.round(secs / 300) * 5));
  $$('#ex button').forEach((b) => b.classList.toggle('on', +b.dataset.m * 60 === secs));
  if (src !== 'in') { const u = secs % 3600 === 0 ? 3600 : secs % 60 === 0 ? 60 : 1; $('#cu').value = u; $('#cn').value = secs / u; }
};
$$('#ex button').forEach((b) => b.onclick = () => { setS(+b.dataset.m * 60); vib(8); });
$('#sl').oninput = () => setS(+$('#sl').value * 60);
const fromIn = () => { const v = parseFloat($('#cn').value); if (v > 0) setS(v * +$('#cu').value, 'in'); };
$('#cn').oninput = fromIn;
$('#cu').onchange = () => { fromIn(); setS(secs); };
$('#cn').onchange = () => setS(secs);
$('#eye').onclick = () => { const p = $('#pw'); p.type = p.type === 'password' ? 'text' : 'password'; $('#eye').classList.toggle('on'); };
$('#b2').onclick = () => step(1);
setS(900);

/* AI expiry suggestion: deterministic (lowercased input, temperature 0, cached per input) */
$('#sg').onclick = async () => {
  const t = $('#ds').value.trim().toLowerCase();
  if (!t) return;
  const b = $('#sg'), r = $('#sgr'), ck = 'sg:' + t;
  r.hidden = false;
  let m = null;
  try { m = +sessionStorage.getItem(ck) || null; } catch {}
  if (!m) {
    b.disabled = true; r.textContent = 'Thinking…';
    const o = await ai('expiry', t);
    b.disabled = false;
    m = o.minutes ? Math.min(1440, Math.max(1, Math.round(o.minutes))) : null;
    if (m) try { sessionStorage.setItem(ck, m); } catch {}
  }
  if (m) { setS(m * 60); r.textContent = 'Suggested: ' + fmt(m * 60); }
  else r.textContent = 'Could not get a suggestion right now.';
};

const ring = (p) => { $('#rg').classList.remove('spin'); $('#rf').style.strokeDashoffset = 264 * (1 - p); $('#pc').textContent = Math.round(p * 100) + '%'; };
const upload = (blob, h) => new Promise((ok, no) => {
  const x = new XMLHttpRequest();
  x.open('POST', '/api/drop');
  for (const k in h) x.setRequestHeader(k, h[k]);
  x.upload.onprogress = (e) => e.lengthComputable && ring(e.loaded / e.total);
  x.onload = () => (x.status === 200 ? ok(JSON.parse(x.responseText)) : no(x.status));
  x.onerror = () => no(0);
  x.send(blob);
});

$('#go').onclick = async () => {
  err(2, '');
  let bytes, mime;
  if (tab === 'file') { mime = file.type; bytes = new Uint8Array(await file.arrayBuffer()); }
  else { mime = 'text/plain'; bytes = E.encode($('#tx').value.trim()); }
  // fingerprint of the ORIGINAL file, computed locally (file itself never leaves the browser for this)
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const fname = tab === 'file' ? file.name : 'pasted-text.txt';
  $('#up').hidden = false; $('#rg').classList.add('spin'); $('#pc').textContent = ''; $('#ut').textContent = 'Encrypting…'; $('#rf').style.strokeDashoffset = 264;
  try {
    const h = E.encode(JSON.stringify({ t: mime, l: $('#lb').value.trim().slice(0, 40) }));
    const p = new Uint8Array(4 + h.length + bytes.length);
    new DataView(p.buffer).setUint32(0, h.length);
    p.set(h, 4); p.set(bytes, 4 + h.length);

    const k = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const pw = $('#pw').value;
    const key = await mkKey(k, pw, salt);
    const v = await enc(key, E.encode('ok'));
    const vf = new Uint8Array(16 + v.length); vf.set(salt); vf.set(v, 16);
    const blob = await enc(key, p);

    const tk = window.getToken ? await window.getToken().catch(() => null) : null;
    $('#ut').textContent = 'Uploading…';
    const { id, ttl } = await upload(blob, { 'x-ttl': String(secs), ...(tk ? { authorization: 'Bearer ' + tk } : {}), 'x-once': $('#once').checked ? '1' : '0', 'x-pw': pw ? '1' : '0', 'x-vf': b64(vf) });
    link = `${location.origin}/v/${id}#${b64(k)}`;
    const d = new Date(Date.now() + ttl * 1000);
    const tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const when = d.toDateString() === new Date().toDateString() ? tm : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ' at ' + tm;
    const once = $('#once').checked;
    $('#xp').textContent = `This link expires at ${when}`;
    $('#lk').textContent = link;
    $('#rn').textContent = [once ? 'Destroyed after first view' : '', pw ? 'Password protected' : '', 'Keep the full link, the key is inside it.'].filter(Boolean).join(' · ');
    $('#wa').href = 'https://wa.me/?text=' + encodeURIComponent(`🔒 I’ve shared a private file with you on Europa Drop.\nIt is view-only and expires at ${when}${once ? ' (it can be opened only once)' : ''}.\n\n${link}` + (pw ? '\n\nA password is needed. I’ll send it separately.' : ''));
    R0 = { hash, fileName: fname, dropId: id }; RC = getRc();
    ring(1); await sleep(350);
    $('#up').hidden = true; step(3); vib(40);
    qr();
  } catch (e) {
    $('#up').hidden = true;
    if (e === 429) showLogin();
    else err(2, e === 413 ? 'The file is too large for the server. Please try a smaller one.' : 'Upload failed. Please check your connection and try again.');
  }
};

async function qr() {
  try {
    if (!window.QRCode) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    $('#qr').innerHTML = '';
    new QRCode($('#qr'), { text: link, width: 168, height: 168, correctLevel: QRCode.CorrectLevel.M });
  } catch { $('#qw').hidden = true; }
}

/* ---- step 3 ---- */
$('#cp').onclick = async () => {
  try { await navigator.clipboard.writeText(link); } catch {}
  vib(30);
  $('#cp').textContent = 'Copied ✓';
  setTimeout(() => ($('#cp').textContent = 'Copy link'), 1800);
};
$('#nw').onclick = () => location.reload();

/* ---- proof of share receipt ---- */
let RCE = '';
const getRc = async () => {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('/api/receipt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(R0) });
      if (r.ok) return { ...R0, ...(await r.json()) };
      RCE = (await r.json().catch(() => ({}))).e || String(r.status);
    } catch { RCE = 'network'; }
    if (RCE === 'cfg' || RCE === 'bad') break;
    await sleep(700);
  }
  return null;
};
const toData = async (u) => { const b = await (await fetch(u)).blob(); return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }); };
async function pdf(r) {
  if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if (!window.QRCode) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
  const d = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), L = 18, W = 174;
  const lat = (s) => String(s).replace(/[^\x20-\xFF]/g, '?');
  const lg = await toData('/logo-light.png'), im = new Image(); im.src = lg; await im.decode();
  d.addImage(lg, 'PNG', L, 16, 14 * im.width / im.height, 14);
  d.setFont('helvetica', 'bold').setFontSize(20).setTextColor(20).text('Proof of Share Receipt', L, 44);
  let y = 58;
  const row = (k, v, mono) => {
    d.setFont('helvetica', 'normal').setFontSize(9).setTextColor(120).text(k.toUpperCase(), L, y); y += 5;
    d.setFont(mono ? 'courier' : 'helvetica', 'normal').setFontSize(mono ? 8.5 : 11).setTextColor(20);
    const ls = d.splitTextToSize(mono ? lat(v).replace(/(.{80})/g, '$1\n') : lat(v), W); d.text(ls, L, y); y += ls.length * (mono ? 4 : 5.2) + 6;
  };
  row('File name', r.fileName);
  row('File fingerprint (SHA-256)', r.hash, 1);
  row('Shared at (UTC)', r.time.replace('T', ' ').replace(/\.\d+Z$/, ' UTC'));
  row('Shared at (local)', new Date(r.time).toLocaleString() + ' · ' + Intl.DateTimeFormat().resolvedOptions().timeZone);
  row('Drop ID', r.dropId, 1);
  row('Receipt Code', r.code, 1);
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.append(box);
  new QRCode(box, { text: `${location.origin}/verify#${r.code}`, width: 300, height: 300, correctLevel: QRCode.CorrectLevel.L });
  await sleep(80);
  const qd = box.querySelector('canvas').toDataURL('image/png'); box.remove();
  d.addImage(qd, 'PNG', L, y, 42, 42);
  d.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90).text(['Scan to verify, or open', location.origin + '/verify', 'and paste the Receipt Code.'], L + 48, y + 8);
  y += 52;
  d.setFontSize(10).setTextColor(20).text(d.splitTextToSize('This proves which file was shared and when. It does not prove it was opened.', W), L, y);
  d.setFontSize(8).setTextColor(130).text('Europa Drop · Powered by Europa AI · by Europa Crest', L, 287);
  d.save('Europa-Drop-Receipt-' + r.dropId.slice(0, 8) + '.pdf');
}
$('#rc').onclick = async () => {
  const b = $('#rc'), t = $('#rct'); b.disabled = true; t.textContent = 'Preparing receipt…';
  try { const r = await RC; if (!r) throw new Error('srv:' + RCE); await pdf(r); t.textContent = 'Receipt saved ✓'; vib(30); }
  catch (e) {
    console.error('receipt', e); RC = getRc();
    t.textContent = e.message === 'srv:cfg' ? 'Server setup missing (RECEIPT_SECRET)' : `Receipt failed (${String(e.message).slice(0, 30)}). Tap to retry`;
  }
  b.disabled = false;
  setTimeout(() => (t.textContent = 'Download Receipt'), 4000);
};

/* ---- login modal (guest limit) ---- */
const lm = $('#lm');
const showLogin = () => { $('#lme').hidden = true; lm.classList.remove('cl'); lm.hidden = false; vib(30); };
const hideLogin = () => { lm.classList.add('cl'); setTimeout(() => (lm.hidden = true), 250); };
$('#lx').onclick = hideLogin;
lm.addEventListener('click', (e) => { if (e.target === lm) hideLogin(); });
$('#lg').onclick = async () => {
  const b = $('#lg'); b.disabled = true;
  try { await window.loginGoogle(); hideLogin(); setTimeout(() => $('#go').click(), 350); }
  catch { const x = $('#lme'); x.textContent = 'Sign-in was cancelled or blocked. Please allow the popup and try again.'; x.hidden = false; }
  b.disabled = false;
};
