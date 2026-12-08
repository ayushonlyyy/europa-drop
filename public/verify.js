let f = null;
const hx = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const er = (m) => { $('#er').textContent = m; $('#er').hidden = !m; };
const MB = (n) => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' MB';
if (location.hash.length > 1) $('#rcode').value = location.hash.slice(1);

$('#f').onchange = (e) => {
  f = e.target.files[0]; if (!f) return;
  $('#nm').textContent = f.name; $('#sz').textContent = MB(f.size);
  $('#dz').hidden = true; $('#pv').hidden = false; $('#rs').hidden = true; er('');
};
$('#rm').onclick = () => { f = null; $('#f').value = ''; $('#pv').hidden = true; $('#dz').hidden = false; $('#rs').hidden = true; };
['dragover', 'dragenter'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.add('dr'); }));
['dragleave', 'drop'].forEach((n) => $('#dz').addEventListener(n, (e) => { e.preventDefault(); $('#dz').classList.remove('dr'); }));
$('#dz').addEventListener('drop', (e) => { const x = e.dataTransfer.files[0]; if (x) { $('#f').files = e.dataTransfer.files; $('#f').onchange({ target: { files: [x] } }); } });

const result = (r) => {
  const x = $('#rs'); x.hidden = false;
  x.className = 'res ' + (r.ok ? 'ok2' : 'bad');
  x.innerHTML = (r.ok ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7.500 12.500l3 3 6-7"/></svg>' : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/></svg>') + '<b></b><small></small>';
  const b = x.querySelector('b'), s = x.querySelector('small');
  if (r.ok) {
    b.textContent = 'Verified: this exact file was shared on ' + new Date(r.time).toLocaleString();
    s.textContent = `${r.fileName} · UTC ${r.time} · Drop ${r.dropId}`; vib(30);
  } else if (r.reason === 'mismatch') {
    b.textContent = 'Does not match'; s.textContent = 'This file is different from the one in the receipt.'; vib([60, 40, 60]);
  } else {
    b.textContent = 'Invalid signature'; s.textContent = 'The Receipt Code is not valid. Make sure the full code was pasted.'; vib([60, 40, 60]);
  }
};
$('#vb').onclick = async () => {
  er(''); $('#rs').hidden = true;
  const c = $('#rcode').value.trim();
  if (!f) return er('Please choose the file first.');
  if (!c) return er('Please paste the Receipt Code.');
  const b = $('#vb'); b.disabled = true; b.textContent = 'Checking…';
  try {
    const hash = hx(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
    const r = await fetch('/api/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c, hash }) });
    result(await r.json());
  } catch { er('Could not verify right now. Please try again.'); }
  b.disabled = false; b.textContent = 'Verify';
};
