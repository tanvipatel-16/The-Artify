'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => { try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
async function api(path, options) {
  const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
const STATUSES = ['New', 'Replied', 'Commission started', 'Closed'];

async function loadDash() {
  const [inq, art, per] = await Promise.all([
    api('/api/admin/inquiries'), api('/api/admin/artworks'), api('/api/admin/perspectives')]);
  $('stNew').textContent = inq.inquiries.filter(i => i.status === 'New').length;
  $('stReplied').textContent = inq.inquiries.filter(i => i.status === 'Replied').length;
  $('stStarted').textContent = inq.inquiries.filter(i => i.status === 'Commission started').length;
  $('inqBody').innerHTML = inq.inquiries.length ? inq.inquiries.map(i =>
    '<tr><td>' + esc(i.name) + '</td><td>' + esc(i.email) + '</td><td>' + esc(i.message) + '</td><td>' + fmtDate(i.created_at) + '</td>' +
    '<td><select data-inq="' + i.id + '">' + STATUSES.map(s => '<option' + (s === i.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></td></tr>').join('')
    : '<tr><td colspan="5">No inquiries yet.</td></tr>';
  document.querySelectorAll('[data-inq]').forEach(sel => sel.onchange = async () => {
    try { await api('/api/admin/inquiries/' + sel.dataset.inq, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) }); $('dashMsg').textContent = 'Status saved.'; loadDash(); }
    catch (e) { $('dashMsg').textContent = e.message; }
  });
  $('artBody').innerHTML = art.artworks.length ? art.artworks.map(a =>
    '<tr><td><img src="' + esc(a.image_url) + '" alt=""></td><td>' + esc(a.title) + '</td><td>' + esc(a.category) + '</td>' +
    '<td><button class="del" data-del-art="' + a.id + '">Delete</button></td></tr>').join('')
    : '<tr><td colspan="4">No uploaded artworks yet — the 9 default works are on the website.</td></tr>';
  document.querySelectorAll('[data-del-art]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this artwork from the website?')) return;
    await api('/api/admin/artworks/' + b.dataset.delArt, { method: 'DELETE' }); loadDash();
  });
  $('perspBody').innerHTML = per.perspectives.length ? per.perspectives.map(p =>
    '<tr><td>' + esc(p.artwork_title) + '</td><td>' + esc(p.name || '—') + '</td><td>' + esc(p.message) + '</td><td>' + fmtDate(p.created_at) + '</td>' +
    '<td><button class="del" data-del-per="' + p.id + '">Delete</button></td></tr>').join('')
    : '<tr><td colspan="5">No perspectives yet.</td></tr>';
  document.querySelectorAll('[data-del-per]').forEach(b => b.onclick = async () => {
    await api('/api/admin/perspectives/' + b.dataset.delPer, { method: 'DELETE' }); loadDash();
  });
}
function showDash() { $('loginView').hidden = true; $('dashView').hidden = false; $('logoutLink').hidden = false; loadDash().catch(e => { $('dashMsg').textContent = e.message; }); }

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); $('loginMsg').textContent = 'Signing in…';
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: $('loginUser').value, password: $('loginPass').value }) });
    showDash();
  } catch (err) { $('loginMsg').textContent = err.message; }
});
$('logoutLink').addEventListener('click', async e => {
  e.preventDefault(); await api('/api/admin/logout', { method: 'POST', body: '{}' }).catch(() => {});
  location.reload();
});
api('/api/admin/me').then(showDash).catch(() => {});

/* Gallery upload with client-side resize (max 1600px, JPEG) */
let photoData = '';
$('uploadBox').addEventListener('click', () => $('artPhoto').click());
$('artPhoto').addEventListener('change', () => {
  const file = $('artPhoto').files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    photoData = canvas.toDataURL('image/jpeg', 0.85);
    $('artPreview').src = photoData; $('artPreview').hidden = false;
    $('uploadText').textContent = 'Photo chosen — tap to change';
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
});
$('artForm').addEventListener('submit', async e => {
  e.preventDefault(); $('artMsg').textContent = 'Adding artwork…';
  try {
    await api('/api/admin/artworks', { method: 'POST', body: JSON.stringify({
      title: $('artTitle').value, category: $('artCategory').value, story: $('artStory').value, photo_data: photoData }) });
    $('artMsg').textContent = 'Artwork added — website gallery me dikhegi.';
    e.target.reset(); photoData = ''; $('artPreview').hidden = true; $('uploadText').textContent = 'Choose photo from gallery';
    loadDash();
  } catch (err) { $('artMsg').textContent = err.message; }
});
