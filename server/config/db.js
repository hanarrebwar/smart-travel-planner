// Data Storage layer connection (MySQL 8) using a connection pool and prepared statements.
const mysql = require('mysql2/promise');
const { utcOffset } = require('../utils/time');

let pool;

function sslOption() {
  if (process.env.DB_SSL !== 'true') return undefined;
  // Cloud MySQL services (e.g. Aiven, TiDB Cloud) need TLS. A CA certificate can be given in DB_SSL_CA.
  if (process.env.DB_SSL_CA) return { ca: process.env.DB_SSL_CA.replace(/\\n/g, '\n'), rejectUnauthorized: true };
  // Cloud services such as TiDB Cloud use certificates trusted by Node.js by default
  return { minVersion: 'TLSv1.2', rejectUnauthorized: true };
}

// For a MySQL server on this same computer (localhost) the password exchange key may be fetched
// directly; remote/cloud databases must use TLS instead (DB_SSL=true).
function isLocal() {
  return ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST || 'localhost');
}

function connectionOptions() {
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    ssl: sslOption(),
    allowPublicKeyRetrieval: isLocal() && process.env.DB_SSL !== 'true'
  };
}

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...connectionOptions(),
      database: process.env.DB_NAME || 'smart_travel',
      waitForConnections: true,
      connectionLimit: process.env.VERCEL ? 3 : 10,
      dateStrings: true, // keep DATE / TIME values as plain strings (no time-zone shifts)
      decimalNumbers: true
    });
    // TIMESTAMP columns are read in the application time zone. Cloud databases (TiDB) run in UTC,
    // which would show every notification and email three hours early.
    pool.on('connection', conn => conn.query(`SET time_zone = '${utcOffset()}'`));
  }
  return pool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

module.exports = { getPool, query, close, connectionOptions };
