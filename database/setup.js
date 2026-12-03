// Creates the database tables (schema.sql) and the first administrator account.
// Run directly with:  npm run db:setup
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const db = require('../server/config/db');

async function createDatabaseIfMissing() {
  const name = process.env.DB_NAME || 'smart_travel';
  try {
    const conn = await mysql.createConnection(db.connectionOptions());
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.end();
  } catch (err) {
    // Some hosted databases do not allow CREATE DATABASE; the database then already exists.
    if (process.env.DEBUG) console.warn('CREATE DATABASE skipped:', err.message);
  }
}

async function ensureSchema() {
  await createDatabaseIfMissing();
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    .split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
  for (const stmt of sql.split(';').map(s => s.trim()).filter(Boolean)) {
    await db.getPool().query(stmt);
  }
  const admins = await db.query("SELECT user_id FROM users WHERE role = 'admin' LIMIT 1");
  if (!admins.length) {
    const email = (process.env.ADMIN_EMAIL || 'admin@travel.local').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Admin@12345';
    const hash = await bcrypt.hash(password, 10);
    await db.query("INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'admin')", ['System Administrator', email, hash]);
    console.log(`Admin account created: ${email}`);
  }
}

// Used when the server starts: schema + admin, and the STD demo data when SEED_DEMO=true
// (for hosts without a command line, such as Vercel).
async function prepare() {
  await ensureSchema();
  if (process.env.SEED_DEMO === 'true') {
    const exists = await db.query('SELECT user_id FROM users WHERE email = ?', ['hanar@email.com']);
    if (!exists.length) await require('./seed').seedDemo({ closeAfter: false });
  }
}

module.exports = { ensureSchema, prepare };

if (require.main === module) {
  ensureSchema().then(() => { console.log('Database is ready.'); return db.close(); })
    .catch(err => { console.error('Database setup failed:', err.message); process.exit(1); });
}
