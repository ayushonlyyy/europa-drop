let tab = 'file', file = null, mins = 15;
const err = (m) => { const e = $('#er'); e.textContent = m; e.hidden = !m; };

/* tabs */
$$('.tabs button').forEach((b) => b.onclick = () => {
  tab = b.dataset.t;
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('#dz').hidden = tab !== 'file';
  $('#tx').hidden = tab !== 'text';
  err('');
});

/* file picking */
const setFile = (f) => {
  if (!f) return;
  file = f;
  $('#dz b').textContent = f.name;
  $('#dz small').textContent = (f.size / 1048576).toFixed(2) + ' MB';
};
$('#f').onchange = (e) => setFile(e.target.files[0]);
['dragover', 'dragenter'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.add('dr'); }));
['dragleave', 'drop'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.remove('dr'); }));
$('#dz').addEventListener('drop', (e) => setFile(e.dataTransfer.files[0]));

/* expiry */
const setMins = (n) => {
  mins = n;
  const preset = [15, 30, 60].includes(n);
  $$('#ex button').forEach((b) => b.classList.toggle('on', preset ? +b.dataset.m === n : b.dataset.m === 'c'));
  $('#cu').hidden = preset;
  if (!preset) $('#cu').value = n;
};
$$('#ex button').forEach((b) => b.onclick = () => {
  if (b.dataset.m === 'c') { setMins(+$('#cu').value || 120); $('#cu').focus(); } else setMins(+b.dataset.m);
});
$('#cu').oninput = () => { mins = Math.min(1440, Math.max(1, +$('#cu').value || 1)); };

/* AI expiry suggestion: only the typed description is sent */
$('#sg').onclick = async () => {
  const t = $('#ds').value.trim();
  if (!t) return;
  const b = $('#sg'), r = $('#sgr');
  b.disabled = true; r.hidden = false; r.textContent = 'Thinking…';
  const o = await ai('expiry', t);
  b.disabled = false;
  if (o.minutes) { setMins(o.minutes); r.textContent = `Suggested: ${o.minutes >= 60 ? (o.minutes / 60) + ' h' : o.minutes + ' min'}. ${o.reason}`; }
  else r.textContent = 'Could not get a suggestion right now.';
};

/* create */
$('#go').onclick = async () => {
  err('');
  let bytes, mime;
  if (tab === 'file') {
    if (!file) return err('Choose a file first.');
    if (file.size > 20 * 1048576) return err('File is larger than 20 MB.');
    mime = file.type;
    if (!/^image\/(png|jpe?g|webp|gif)$|^application\/pdf$/.test(mime)) return err('Only images or PDF are supported.');
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const t = $('#tx').value.trim();
    if (!t) return err('Paste some text first.');
    mime = 'text/plain';
    bytes = E.encode(t);
  }
  if (!(mins >= 1 && mins <= 1440)) return err('Expiry must be 1 to 1440 minutes.');
  const go = $('#go');
  go.disabled = true; go.classList.add('load'); go.textContent = 'Encrypting…';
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

    go.textContent = 'Uploading…';
    const r = await fetch('/api/drop', {
      method: 'POST',
      headers: { 'x-ttl': String(mins * 60), 'x-once': $('#once').checked ? '1' : '0', 'x-pw': pw ? '1' : '0', 'x-vf': b64(vf) },
      body: blob,
    });
    if (!r.ok) throw 0;
    const { id } = await r.json();
    $('#lk').textContent = `${location.origin}/v/${id}#${b64(k)}`;
    $('#rn').textContent = `Expires in ${mins >= 60 ? +(mins / 60).toFixed(1) + ' h' : mins + ' min'}${$('#once').checked ? ' · destroyed after first view' : ''}${pw ? ' · password protected' : ''}. The key is inside the link, so keep it complete.`;
    $('#fm').hidden = true; $('#res').hidden = false;
  } catch {
    err('Upload failed. Please try again.');
  }
  go.disabled = false; go.classList.remove('load'); go.textContent = 'Create secure link';
};

$('#cp').onclick = async () => {
  try { await navigator.clipboard.writeText($('#lk').textContent); } catch {}
  $('#cp').textContent = 'Copied ✓';
  setTimeout(() => $('#cp').textContent = 'Copy link', 1800);
};
$('#nw').onclick = () => location.reload();
