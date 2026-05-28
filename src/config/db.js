const { Pool } = require('pg');
const logger = require('../utils/logger');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'urlshortener',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: 10,                // max connections in pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('connect', () => logger.info('New PostgreSQL client connected'));
pool.on('error', (err) => logger.error('PostgreSQL pool error', { error: err.message }));

/**
 * Run a parameterized query against the pool.
 * Usage: db.query('SELECT * FROM urls WHERE short_code = $1', [code])
 */
const query = (text, params) => pool.query(text, params);

const disconnect = () => pool.end();

module.exports = { query, disconnect, pool };
