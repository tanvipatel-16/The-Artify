'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { hashPassword } = require('../auth');
const { createMemoryStore } = require('../db');

process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD_HASH = hashPassword('test-only-password');
process.env.SESSION_SECRET = 'test-only-session-secret';
delete process.env.DATABASE_URL; delete process.env.NODE_ENV;

const { createApp } = require('../server');
let server, base, cookie = '';

test.before(async () => {
  const app = createApp(createMemoryStore());
  await app.locals.db.init();
  server = app.listen(0);
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => server.close());

async function call(path, options) {
  const res = await fetch(base + path, Object.assign({ headers: { 'Content-Type': 'application/json', Cookie: cookie } }, options || {}));
  return { res, data: await res.json().catch(() => ({})) };
}

test('health + pages + security headers + server files hidden', async () => {
  const health = await call('/api/health');
  assert.strictEqual(health.res.status, 200);
  assert.strictEqual(health.data.db, 'memory');
  for (const page of ['/', '/admin.html', '/contact.html', '/privacy.html', '/terms.html', '/style.css', '/script.js', '/admin.css', '/admin.js', '/page.css', '/vendor/gsap.min.js']) {
    const res = await fetch(base + page);
    assert.strictEqual(res.status, 200, page);
    assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/);
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
  }
  for (const secret of ['/server.js', '/brand-images.js', '/images.js', '/artist-photo.js', '/db.js', '/auth.js', '/package.json', '/.env', '/.env.example', '/render.yaml']) {
    assert.strictEqual((await fetch(base + secret)).status, 404, secret);
  }
});

test('inquiry + perspective submit, validation, honeypot', async () => {
  assert.strictEqual((await call('/api/inquiries', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'bad', message: '' }) })).res.status, 400);
  const inq = await call('/api/inquiries', { method: 'POST', body: JSON.stringify({ name: 'Test Visitor', email: 'test@example.com', message: 'Paint a lotus for my home' }) });
  assert.strictEqual(inq.res.status, 201); assert.ok(inq.data.id);
  const per = await call('/api/perspectives', { method: 'POST', body: JSON.stringify({ artwork_title: 'The Arch of Becoming', name: 'Visitor', message: 'I see myself blooming' }) });
  assert.strictEqual(per.res.status, 201);
  assert.strictEqual(per.data.perspective.message, 'I see myself blooming');
  assert.strictEqual(per.data.perspective.name, undefined);
  const wall = await call('/api/perspectives');
  assert.strictEqual(wall.res.status, 200);
  assert.strictEqual(wall.data.perspectives.length, 1);
  assert.strictEqual(wall.data.perspectives[0].artwork_title, 'The Arch of Becoming');
  assert.strictEqual(wall.data.perspectives[0].message, 'I see myself blooming');
  assert.strictEqual(wall.data.perspectives[0].name, undefined);
  assert.strictEqual((await call('/api/perspectives', { method: 'POST', body: JSON.stringify({ message: '' }) })).res.status, 400);
});

test('admin login -> inquiries/status -> perspectives -> artwork upload/delete', async () => {
  assert.strictEqual((await call('/api/admin/inquiries')).res.status, 401);
  assert.strictEqual((await call('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'wrong' }) })).res.status, 401);
  const login = await call('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'test-only-password' }) });
  assert.strictEqual(login.res.status, 200);
  cookie = (login.res.headers.get('set-cookie') || '').split(';')[0];
  assert.match(cookie, /^artify_admin=/);
  assert.match(login.res.headers.get('set-cookie'), /HttpOnly/);

  const list = await call('/api/admin/inquiries');
  assert.strictEqual(list.data.inquiries.length, 1);
  const patched = await call('/api/admin/inquiries/' + list.data.inquiries[0].id, { method: 'PATCH', body: JSON.stringify({ status: 'Replied' }) });
  assert.strictEqual(patched.data.inquiry.status, 'Replied');
  assert.strictEqual((await call('/api/admin/inquiries/' + list.data.inquiries[0].id, { method: 'PATCH', body: JSON.stringify({ status: 'Hacked' }) })).res.status, 400);

  const pers = await call('/api/admin/perspectives');
  assert.strictEqual(pers.data.perspectives.length, 1);
  assert.strictEqual(pers.data.perspectives[0].artwork_title, 'The Arch of Becoming');

  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==';
  const up = await call('/api/admin/artworks', { method: 'POST', body: JSON.stringify({ title: 'Morning Lotus', category: 'Botanical', story: 'A new bloom.', photo_data: jpeg }) });
  assert.strictEqual(up.res.status, 201);
  assert.match(up.data.artwork.image_url, /^\/api\/artworks\/\d+\/photo$/);
  assert.strictEqual(up.data.artwork.photo_data, undefined);

  const pub = await call('/api/artworks');
  assert.strictEqual(pub.data.artworks.length, 1);
  const photo = await fetch(base + up.data.artwork.image_url);
  assert.strictEqual(photo.status, 200);
  assert.strictEqual(photo.headers.get('content-type'), 'image/jpeg');

  const fake = await call('/api/admin/artworks', { method: 'POST', body: JSON.stringify({ title: 'Fake', photo_data: 'data:image/jpeg;base64,' + Buffer.from('not a photo').toString('base64') }) });
  assert.strictEqual(fake.res.status, 400);
  assert.strictEqual((await call('/api/admin/artworks', { method: 'POST', body: JSON.stringify({ title: 'No Photo' }) })).res.status, 400);

  assert.strictEqual((await call('/api/admin/artworks/' + up.data.artwork.id, { method: 'DELETE' })).res.status, 200);
  assert.strictEqual((await fetch(base + up.data.artwork.image_url)).status, 404);
});

test('security: malformed cookie + cross-origin admin blocked', async () => {
  assert.strictEqual((await fetch(base + '/api/admin/me', { headers: { Cookie: 'artify_admin=%E0%A4%A' } })).status, 401);
  const cross = await fetch(base + '/api/admin/artworks/1', { method: 'DELETE', headers: { Cookie: cookie, Origin: 'https://evil.example.com' } });
  assert.strictEqual(cross.status, 403);
  assert.strictEqual((await fetch(base + '/api/health')).status, 200);
});

test('SEO: robots, sitemap, og image, meta tags', async () => {
  const robots = await fetch(base + '/robots.txt');
  assert.strictEqual(robots.status, 200);
  assert.match(await robots.text(), /Sitemap: https:\/\/artify-3z7c\.onrender\.com\/sitemap\.xml/);
  const sitemap = await fetch(base + '/sitemap.xml');
  assert.strictEqual(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type') || '', /xml/);
  assert.match(await sitemap.text(), /<loc>https:\/\/artify-3z7c\.onrender\.com\/<\/loc>/);
  const og = await fetch(base + '/og-image.jpg');
  assert.strictEqual(og.status, 200);
  assert.match(og.headers.get('content-type') || '', /image\/jpeg/);
  assert.ok((await og.arrayBuffer()).byteLength > 50000, 'og thumbnail bytes');
  for (const iconPath of ['/icon.png', '/favicon.png', '/favicon.ico', '/apple-touch-icon.png']) {
    const icon = await fetch(base + iconPath);
    assert.strictEqual(icon.status, 200, iconPath);
    assert.match(icon.headers.get('content-type') || '', /image\/png/, iconPath);
    assert.ok((await icon.arrayBuffer()).byteLength > 1000, iconPath);
  }
  const home = await (await fetch(base + '/')).text();
  for (const tag of ['rel="canonical"', 'property="og:title"', 'property="og:image" content="https://artify-3z7c.onrender.com/og-image.jpg"', 'property="og:image:width" content="1200"', 'name="twitter:image" content="https://artify-3z7c.onrender.com/og-image.jpg"', 'rel="icon" type="image/png" sizes="512x512" href="/icon.png"', 'rel="apple-touch-icon"', 'name="twitter:card"', 'application/ld+json', 'VisualArtwork']) {
    assert.ok(home.includes(tag), tag);
  }
});

test('audit fixes: meta description length, form labels, policy footer links', async () => {
  const home = await (await fetch(base + '/')).text();
  const m = home.match(/<meta name="description" content="([^"]+)">/);
  assert.ok(m, 'meta description present');
  assert.ok(m[1].length >= 50 && m[1].length <= 170, 'meta description 50-170 chars: ' + m[1].length);
  for (const frag of ['http-equiv="Content-Security-Policy"', 'for="inqName"', 'for="inqEmail"', 'for="inqMessage"', 'for="pname"', 'for="ptext"', 'href="/contact.html"', 'href="/privacy.html"', 'href="/terms.html"', 'mailto:ptanvi628@gmail.com']) {
    assert.ok(home.includes(frag), frag);
  }
  const admin = await (await fetch(base + '/admin.html')).text();
  for (const frag of ['for="loginUser"', 'for="loginPass"', 'for="artTitle"', 'for="artCategory"', 'for="artStory"', 'for="artPhoto"']) {
    assert.ok(admin.includes(frag), frag);
  }
});

test('audit round 2: strict CSP, cached artwork JPEGs, no inline styles, deferred scripts', async () => {
  const homeRes = await fetch(base + '/');
  const csp = homeRes.headers.get('content-security-policy') || '';
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  const home = await homeRes.text();
  assert.ok(!home.includes('style="'), 'no inline style attributes');
  assert.ok(!home.includes('unsafe-inline'), 'no unsafe-inline in meta CSP');
  assert.ok(!home.includes('images.js') && !home.includes('artist-photo.js'), 'no base64 image scripts');
  assert.ok(home.includes('rel="preload" as="image" href="/art/lotus.jpg"'), 'hero preload');
  assert.ok(home.includes('fetchpriority="high"'), 'hero fetchpriority');
  assert.ok(home.includes('<script defer src="script.js">'), 'deferred main script');
  for (const img of ['/art/lotus.jpg', '/art/cat-moon.jpg', '/artist-photo.jpg']) {
    const res = await fetch(base + img);
    assert.strictEqual(res.status, 200, img);
    assert.match(res.headers.get('content-type') || '', /image\/jpeg/, img);
    assert.match(res.headers.get('cache-control') || '', /max-age=604800/, img);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(buf.length > 10000 && buf[0] === 0xff && buf[1] === 0xd8, img + ' jpeg bytes');
  }
  assert.strictEqual((await fetch(base + '/art/nope.jpg')).status, 404);
  const css = await fetch(base + '/style.css');
  assert.match(css.headers.get('cache-control') || '', /max-age=86400/);
  const cssText = await css.text();
  assert.match(cssText, /nav \.links a\{[^}]*min-height:44px/);
  assert.match(cssText, /\.filters button\{min-height:44px\}/);
  for (const page of ['/contact.html', '/privacy.html', '/terms.html']) {
    const text = await (await fetch(base + page)).text();
    assert.ok(!text.includes('<style>') && !text.includes('unsafe-inline'), page);
    assert.ok(text.includes('/page.css'), page);
  }
});
