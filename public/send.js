let tab = 'file', file = null, mins = 15, link = '', pvu = '';
const fmt = (m) => (m < 60 ? m + ' min' : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);
const MB = (n) => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' MB';
const step = (n) => {
  $$('.step').forEach((s) => s.classList.toggle('on', s.id === 's' + n));
  $('#pb').style.width = n * 33.34 + '%'; $('#sn').textContent = n;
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
const setM = (n) => {
  mins = n; $('#sl').value = n; $('#sv').textContent = fmt(n);
  $$('#ex button').forEach((b) => b.classList.toggle('on', +b.dataset.m === n));
};
$$('#ex button').forEach((b) => b.onclick = () => { setM(+b.dataset.m); vib(8); });
$('#sl').oninput = () => setM(+$('#sl').value);
$('#eye').onclick = () => { const p = $('#pw'); p.type = p.type === 'password' ? 'text' : 'password'; $('#eye').classList.toggle('on'); };
$('#b2').onclick = () => step(1);

/* AI expiry suggestion: only the typed description is sent */
$('#sg').onclick = async () => {
  const t = $('#ds').value.trim();
  if (!t) return;
  const b = $('#sg'), r = $('#sgr');
  b.disabled = true; r.hidden = false; r.textContent = 'Thinking…';
  const o = await ai('expiry', t);
  b.disabled = false;
  if (o.minutes) { const n = Math.min(1440, Math.max(15, Math.round(o.minutes / 5) * 5)); setM(n); r.textContent = `Suggested: ${fmt(n)}. ${o.reason}`; }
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

    $('#ut').textContent = 'Uploading…';
    const { id, ttl } = await upload(blob, { 'x-ttl': String(mins * 60), 'x-once': $('#once').checked ? '1' : '0', 'x-pw': pw ? '1' : '0', 'x-vf': b64(vf) });
    link = `${location.origin}/v/${id}#${b64(k)}`;
    const d = new Date(Date.now() + ttl * 1000);
    const tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const when = d.toDateString() === new Date().toDateString() ? tm : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ' at ' + tm;
    const once = $('#once').checked;
    $('#xp').textContent = `This link expires at ${when}`;
    $('#lk').textContent = link;
    $('#rn').textContent = [once ? 'Destroyed after first view' : '', pw ? 'Password protected' : '', 'Keep the full link, the key is inside it.'].filter(Boolean).join(' · ');
    $('#wa').href = 'https://wa.me/?text=' + encodeURIComponent(`🔒 I’ve shared a private file with you on Europa Drop.\nIt is view-only and expires at ${when}${once ? ' (it can be opened only once)' : ''}.\n\n${link}` + (pw ? '\n\nA password is needed. I’ll send it separately.' : ''));
    ring(1); await sleep(350);
    $('#up').hidden = true; step(3); vib(40);
    qr();
  } catch (e) {
    $('#up').hidden = true;
    err(2, e === 413 ? 'The file is too large for the server. Please try a smaller one.' : 'Upload failed. Please check your connection and try again.');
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
