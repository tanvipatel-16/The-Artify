'use strict';
// Storage: PostgreSQL via DATABASE_URL (Neon) in production;
// in-memory locally/tests. Uploaded artwork photos live in PostgreSQL
// because Render's disk is ephemeral.
const STATUSES = ['New', 'Replied', 'Commission started', 'Closed'];
const CATEGORIES = ['Botanical', 'Abstract', 'Traditional', 'Other'];

function publicArtwork(row) {
  const out = Object.assign({}, row);
  const hasPhoto = !!(row.photo_data || row.has_photo);
  delete out.photo_data; delete out.photo_type; delete out.has_photo;
  if (hasPhoto) out.image_url = '/api/artworks/' + row.id + '/photo';
  return out;
}

function createMemoryStore() {
  let ai = 1, ii = 1, pi = 1;
  const artworks = [], inquiries = [], perspectives = [];
  return {
    kind: 'memory',
    async init() {}, async ping() { return true; }, async close() {},
    async addArtwork(d) { const r = Object.assign({ id: ai++, created_at: new Date().toISOString() }, d); artworks.unshift(r); return publicArtwork(r); },
    async listArtworks() { return artworks.map(publicArtwork); },
    async getArtworkPhoto(id) { const r = artworks.find(x => x.id === id); return r && r.photo_data ? { data: r.photo_data, type: r.photo_type } : null; },
    async deleteArtwork(id) { const i = artworks.findIndex(x => x.id === id); if (i < 0) return false; artworks.splice(i, 1); return true; },
    async addInquiry(d) { const r = Object.assign({ id: ii++, status: 'New', created_at: new Date().toISOString() }, d); inquiries.unshift(r); return r; },
    async listInquiries() { return inquiries.slice(); },
    async updateInquiryStatus(id, status) { const r = inquiries.find(x => x.id === id); if (!r) return null; r.status = status; return r; },
    async addPerspective(d) { const r = Object.assign({ id: pi++, created_at: new Date().toISOString() }, d); perspectives.unshift(r); return r; },
    async listPerspectives() { return perspectives.slice(); },
    async listPublicPerspectives(limit) { return perspectives.slice(0, limit || 60).map(r => ({ id: r.id, artwork_title: r.artwork_title, message: r.message, created_at: r.created_at })); },
    async deletePerspective(id) { const i = perspectives.findIndex(x => x.id === id); if (i < 0) return false; perspectives.splice(i, 1); return true; }
  };
}

function createPostgresStore(connectionString) {
  const { Pool } = require('pg');
  const needsSsl = process.env.DATABASE_SSL === 'true' || /sslmode=require/.test(connectionString) || /neon\.tech/.test(connectionString);
  const pool = new Pool({ connectionString, ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    max: 5, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000, query_timeout: 15000, statement_timeout: 15000 });
  pool.on('error', e => console.error('[artify] database pool error:', e.message));
  return {
    kind: 'postgres',
    async ping() { await pool.query('SELECT 1'); return true; },
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS artworks (
        id SERIAL PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Other',
        story TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
        photo_data BYTEA, photo_type TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await pool.query(`CREATE TABLE IF NOT EXISTS inquiries (
        id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'New', created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await pool.query(`CREATE TABLE IF NOT EXISTS perspectives (
        id SERIAL PRIMARY KEY, artwork_title TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    },
    async addArtwork(d) {
      const r = await pool.query(
        'INSERT INTO artworks (title,category,story,image_url,photo_data,photo_type) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,title,category,story,image_url,created_at,(photo_data IS NOT NULL) AS has_photo',
        [d.title, d.category, d.story, d.image_url, d.photo_data || null, d.photo_type || '']);
      return publicArtwork(r.rows[0]);
    },
    async listArtworks() {
      const r = await pool.query('SELECT id,title,category,story,image_url,created_at,(photo_data IS NOT NULL) AS has_photo FROM artworks ORDER BY created_at DESC,id DESC LIMIT 200');
      return r.rows.map(publicArtwork);
    },
    async getArtworkPhoto(id) {
      const r = await pool.query('SELECT photo_data,photo_type FROM artworks WHERE id=$1', [id]);
      const row = r.rows[0]; return row && row.photo_data ? { data: row.photo_data, type: row.photo_type } : null;
    },
    async deleteArtwork(id) { return (await pool.query('DELETE FROM artworks WHERE id=$1', [id])).rowCount > 0; },
    async addInquiry(d) {
      const r = await pool.query('INSERT INTO inquiries (name,email,message) VALUES ($1,$2,$3) RETURNING *', [d.name, d.email, d.message]);
      return r.rows[0];
    },
    async listInquiries() { return (await pool.query('SELECT * FROM inquiries ORDER BY created_at DESC,id DESC LIMIT 500')).rows; },
    async updateInquiryStatus(id, status) {
      const r = await pool.query('UPDATE inquiries SET status=$1 WHERE id=$2 RETURNING *', [status, id]);
      return r.rows[0] || null;
    },
    async addPerspective(d) {
      const r = await pool.query('INSERT INTO perspectives (artwork_title,name,message) VALUES ($1,$2,$3) RETURNING *', [d.artwork_title, d.name, d.message]);
      return r.rows[0];
    },
    async listPerspectives() { return (await pool.query('SELECT * FROM perspectives ORDER BY created_at DESC,id DESC LIMIT 500')).rows; },
    async listPublicPerspectives(limit) { return (await pool.query('SELECT id,artwork_title,message,created_at FROM perspectives ORDER BY created_at DESC,id DESC LIMIT $1', [Math.min(limit || 60, 100)])).rows; },
    async deletePerspective(id) { return (await pool.query('DELETE FROM perspectives WHERE id=$1', [id])).rowCount > 0; },
    async close() { await pool.end(); }
  };
}

function createStore() {
  if (process.env.DATABASE_URL) return createPostgresStore(process.env.DATABASE_URL);
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is required in production (Neon PostgreSQL).');
  console.warn('[artify] DATABASE_URL not set — in-memory store (data lost on restart).');
  return createMemoryStore();
}
module.exports = { createStore, createMemoryStore, STATUSES, CATEGORIES };
