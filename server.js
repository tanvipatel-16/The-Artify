'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const { createStore, STATUSES, CATEGORIES } = require('./db');
const { verifyPassword, signSession, verifySession, parseCookies } = require('./auth');
const brandImages = require('./brand-images');

const ROOT = __dirname;
const SESSION_COOKIE = 'artify_admin';
const SESSION_MS = 8 * 60 * 60 * 1000;

function rateLimit(max, windowMs) {
  const hits = new Map();
  return function (req, res, next) {
    const now = Date.now(), key = req.ip || 'unknown';
    const list = (hits.get(key) || []).filter(t => now - t < windowMs);
    if (list.length >= max) return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    list.push(now); hits.set(key, list);
    if (hits.size > 10000) hits.forEach((v, k) => { if (!v.length || now - v[v.length - 1] >= windowMs) hits.delete(k); });
    next();
  };
}
const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
function parsePhotoDataUrl(value) {
  if (!value) return null;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(value));
  if (!m) return { error: 'Please choose a JPG, PNG or WebP photo.' };
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) return { error: 'That photo could not be read. Please choose it again.' };
  if (buf.length > MAX_PHOTO_BYTES) return { error: 'Photo is too large (max 5 MB).' };
  const ok = (m[1] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
    (m[1] === 'png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) ||
    (m[1] === 'webp' && buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  if (!ok) return { error: 'That file is not a valid photo. Please choose a JPG or PNG from your gallery.' };
  return { data: buf, type: 'image/' + m[1] };
}

function createApp(store) {
  const app = express();
  const db = store || createStore();
  const adminUser = process.env.ADMIN_USERNAME || 'admin';
  const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
  const sessionSecret = process.env.SESSION_SECRET || '';
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(function (req, res, next) {
    res.set({
      'Content-Security-Policy': ["default-src 'self'", "script-src 'self'",
        "style-src 'self' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: https:",
        "connect-src 'self'", "object-src 'none'", "manifest-src 'self'", "worker-src 'self'",
        "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"].join('; '),
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });
    if (isProd) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  function sameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
  }
  function requireAdmin(req, res, next) {
    if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).json({ error: 'Request blocked.' });
    const session = verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE], sessionSecret);
    if (!session || session.user !== adminUser) return res.status(401).json({ error: 'Please sign in again.' });
    next();
  }

  // Artwork upload (auth first, larger JSON limit only here for base64 photo)
  app.post('/api/admin/artworks', rateLimit(30, 15 * 60 * 1000), requireAdmin, express.json({ limit: '7mb' }), async function (req, res) {
    const body = req.body || {};
    const title = clean(body.title, 120);
    const category = CATEGORIES.includes(body.category) ? body.category : 'Other';
    const story = clean(body.story, 2000);
    const imageUrl = clean(body.image_url, 500);
    if (title.length < 2) return res.status(400).json({ error: 'Please enter the artwork title.' });
    if (imageUrl && !/^https:\/\//.test(imageUrl)) return res.status(400).json({ error: 'Photo link must start with https://' });
    const photo = parsePhotoDataUrl(body.photo_data);
    if (photo && photo.error) return res.status(400).json({ error: photo.error });
    if (!photo && !imageUrl) return res.status(400).json({ error: 'Please choose a photo from your gallery.' });
    try {
      const row = await db.addArtwork({ title, category, story, image_url: imageUrl,
        photo_data: photo ? photo.data : null, photo_type: photo ? photo.type : '' });
      res.status(201).json({ ok: true, artwork: row });
    } catch (e) { console.error('[artify] add artwork failed:', e.message); res.status(500).json({ error: 'Could not add artwork.' }); }
  });

  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', async function (req, res) {
    let dbOk = true;
    try { await Promise.race([db.ping(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]); }
    catch (e) { dbOk = false; }
    res.json({ ok: true, db: db.kind, dbOk });
  });

  app.get('/api/artworks', async function (req, res) {
    try { res.json({ artworks: await db.listArtworks() }); } catch (e) { res.json({ artworks: [] }); }
  });
  app.get('/api/artworks/:id/photo', async function (req, res) {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(404).send('Not found');
    try {
      const photo = await db.getArtworkPhoto(id);
      if (!photo) return res.status(404).send('Not found');
      res.set({ 'Content-Type': photo.type || 'image/jpeg', 'Content-Length': photo.data.length,
        'Content-Disposition': 'inline', 'Cache-Control': 'public, max-age=86400, immutable' });
      res.send(photo.data);
    } catch (e) { res.status(404).send('Not found'); }
  });

  app.post('/api/inquiries', rateLimit(5, 15 * 60 * 1000), async function (req, res) {
    try {
      const body = req.body || {};
      if (body.website) return res.status(201).json({ ok: true }); // honeypot
      const name = clean(body.name, 80), email = clean(body.email, 120), message = clean(body.message, 1500);
      if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
      if (message.length < 5) return res.status(400).json({ error: 'Please tell The Artify what you would like painted.' });
      const row = await db.addInquiry({ name, email, message });
      res.status(201).json({ ok: true, id: row.id });
    } catch (e) { console.error('[artify] inquiry failed:', e.message); res.status(500).json({ error: 'Could not send right now. Please try again.' }); }
  });

  app.get('/api/perspectives', async function (req, res) {
    try { res.json({ perspectives: await db.listPublicPerspectives(60) }); }
    catch (e) { console.error('[artify] public perspectives failed:', e.message); res.json({ perspectives: [] }); }
  });

  app.post('/api/perspectives', rateLimit(10, 15 * 60 * 1000), async function (req, res) {
    try {
      const body = req.body || {};
      if (body.website) return res.status(201).json({ ok: true });
      const artwork_title = clean(body.artwork_title, 120), name = clean(body.name, 80), message = clean(body.message, 1000);
      if (message.length < 2) return res.status(400).json({ error: 'Please write your perspective.' });
      const row = await db.addPerspective({ artwork_title, name, message });
      res.status(201).json({ ok: true, id: row.id, perspective: { id: row.id, artwork_title: row.artwork_title, message: row.message, created_at: row.created_at } });
    } catch (e) { console.error('[artify] perspective failed:', e.message); res.status(500).json({ error: 'Could not save right now.' }); }
  });

  // Admin auth
  app.post('/api/admin/login', rateLimit(10, 15 * 60 * 1000), function (req, res) {
    if (!adminHash || !sessionSecret) return res.status(503).json({ error: 'Admin login is not configured yet (ADMIN_PASSWORD_HASH / SESSION_SECRET).' });
    const body = req.body || {};
    if (clean(body.username, 80) !== adminUser || !verifyPassword(String(body.password || ''), adminHash)) {
      return res.status(401).json({ error: 'Wrong username or password.' });
    }
    const value = signSession({ user: adminUser, exp: Date.now() + SESSION_MS }, sessionSecret);
    const secure = isProd || req.secure ? '; Secure' : '';
    res.set('Set-Cookie', SESSION_COOKIE + '=' + encodeURIComponent(value) +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (SESSION_MS / 1000) + secure);
    res.json({ ok: true });
  });
  app.post('/api/admin/logout', function (req, res) {
    const secure = isProd || req.secure ? '; Secure' : '';
    res.set('Set-Cookie', SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + secure);
    res.json({ ok: true });
  });
  app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ ok: true, user: adminUser }));

  // Admin data
  app.get('/api/admin/artworks', requireAdmin, async (req, res) => {
    try { res.json({ artworks: await db.listArtworks() }); } catch (e) { res.status(500).json({ error: 'Could not load artworks.' }); }
  });
  app.delete('/api/admin/artworks/:id', requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'Invalid artwork.' });
    try { res.json({ ok: await db.deleteArtwork(id) }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); }
  });
  app.get('/api/admin/inquiries', requireAdmin, async (req, res) => {
    try { res.json({ inquiries: await db.listInquiries() }); } catch (e) { res.status(500).json({ error: 'Could not load inquiries.' }); }
  });
  app.patch('/api/admin/inquiries/:id', requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id, 10), status = clean((req.body || {}).status, 40);
    if (!id || !STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid inquiry or status.' });
    try {
      const row = await db.updateInquiryStatus(id, status);
      if (!row) return res.status(404).json({ error: 'Inquiry not found.' });
      res.json({ ok: true, inquiry: row });
    } catch (e) { res.status(500).json({ error: 'Could not update status.' }); }
  });
  app.get('/api/admin/perspectives', requireAdmin, async (req, res) => {
    try { res.json({ perspectives: await db.listPerspectives() }); } catch (e) { res.status(500).json({ error: 'Could not load perspectives.' }); }
  });
  app.delete('/api/admin/perspectives/:id', requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'Invalid perspective.' });
    try { res.json({ ok: await db.deletePerspective(id) }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); }
  });

  app.use(function (err, req, res, next) {
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Photo is too large (max 5 MB).' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Something went wrong. Please try again.' });
    next(err);
  });

  // SEO: robots, sitemap, share image + brand icon
  const SITE_URL = (process.env.SITE_URL || 'https://artify-3z7c.onrender.com').replace(/\/$/, '');
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/\n\nSitemap: ' + SITE_URL + '/sitemap.xml\n');
  });
  app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.sitemaps.org/schemas/sitemap-image/1.1">\n' +
      '  <url>\n    <loc>' + SITE_URL + '/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n' +
      '    <image:image>\n      <image:loc>' + SITE_URL + '/og-image.jpg</image:loc>\n' +
      '      <image:title>The Artify — One artwork. Many perspectives.</image:title>\n' +
      '      <image:caption>Pink lotuses inside a deep-blue Rajasthani arch, painting by Tanvi Patel</image:caption>\n' +
      '    </image:image>\n  </url>\n</urlset>\n');
  });
  // Brand thumbnail (option 1) + icon (option 1), embedded in brand-images.js
  const brand = {
    og: Buffer.from(brandImages.ogJpeg, 'base64'),
    icon: Buffer.from(brandImages.iconPng, 'base64'),
    apple: Buffer.from(brandImages.appleTouchPng, 'base64')
  };
  function sendBrand(buf, type) {
    return (req, res) => {
      res.set({ 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=604800' });
      res.send(buf);
    };
  }
  app.get('/og-image.jpg', sendBrand(brand.og, 'image/jpeg'));
  app.get('/og-image.png', sendBrand(brand.og, 'image/jpeg'));
  app.get('/icon.png', sendBrand(brand.icon, 'image/png'));
  app.get('/favicon.png', sendBrand(brand.icon, 'image/png'));
  app.get('/favicon.ico', sendBrand(brand.icon, 'image/png'));
  app.get('/apple-touch-icon.png', sendBrand(brand.apple, 'image/png'));
  app.get('/apple-touch-icon-precomposed.png', sendBrand(brand.apple, 'image/png'));

  // Default artwork + artist photos: embedded base64 in images.js / artist-photo.js
  // (text-only push), served here as real cached JPEGs so the browser never
  // downloads/parses ~1.7 MB of base64 JavaScript before first paint.
  function embeddedJpeg(dataUrl) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    return m ? Buffer.from(m[1], 'base64') : null;
  }
  const artBuffers = {};
  try {
    const raw = fs.readFileSync(path.join(ROOT, 'images.js'), 'utf8');
    const map = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    Object.keys(map).forEach(name => { const buf = embeddedJpeg(map[name]); if (buf) artBuffers[name] = buf; });
  } catch (e) { console.error('[artify] artwork images unavailable:', e.message); }
  let artistBuffer = null;
  try {
    const raw = fs.readFileSync(path.join(ROOT, 'artist-photo.js'), 'utf8');
    const m = /"(data:image\/jpeg;base64,[A-Za-z0-9+/=]+)"/.exec(raw);
    if (m) artistBuffer = embeddedJpeg(m[1]);
  } catch (e) { console.error('[artify] artist photo unavailable:', e.message); }
  function sendJpeg(buf) {
    return (req, res) => {
      if (!buf) return res.status(404).send('Not found');
      res.set({ 'Content-Type': 'image/jpeg', 'Content-Length': buf.length,
        'Cache-Control': 'public, max-age=604800, immutable' });
      res.send(buf);
    };
  }
  app.get('/art/:name', (req, res) => sendJpeg(artBuffers[req.params.name])(req, res));
  app.get('/artist-photo.jpg', sendJpeg(artistBuffer));

  // Static allowlist only — never serve server files / .env / embedded image data
  app.use('/assets', express.static(path.join(ROOT, 'assets'), { maxAge: '7d', immutable: true }));
  app.use('/vendor', express.static(path.join(ROOT, 'vendor'), { maxAge: '7d', immutable: true }));
  ['index.html', 'admin.html', 'contact.html', 'privacy.html', 'terms.html', 'style.css', 'page.css', 'script.js', 'admin.css', 'admin.js', 'robots.txt', 'sitemap.xml'].forEach(file => {
    app.get('/' + file, (req, res) => {
      res.set('Cache-Control', file.endsWith('.html')
        ? 'public, max-age=0, must-revalidate'
        : 'public, max-age=86400, stale-while-revalidate=604800');
      res.sendFile(path.join(ROOT, file));
    });
  });
  app.get('/', (req, res) => {
    res.set('Cache-Control', 'public, max-age=0, must-revalidate');
    res.sendFile(path.join(ROOT, 'index.html'));
  });
  app.use((req, res) => res.status(404).send('Not found'));
  app.use(function (err, req, res, next) {
    console.error('[artify] unhandled error:', err && err.message);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  app.locals.db = db;
  return app;
}

if (require.main === module) {
  const app = createApp();
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('[artify] listening on port ' + port + ' (db: ' + app.locals.db.kind + ')'));
  (function initDb(attempt) {
    app.locals.db.init()
      .then(() => console.log('[artify] database ready'))
      .catch(e => { console.error('[artify] database init failed (attempt ' + attempt + '):', e.message);
        setTimeout(() => initDb(attempt + 1), Math.min(60000, 5000 * attempt)); });
  })(1);
  process.on('unhandledRejection', e => console.error('[artify] unhandled rejection:', e && e.message));
}
module.exports = { createApp };
