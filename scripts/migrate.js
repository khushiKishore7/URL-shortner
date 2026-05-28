/**
 * scripts/migrate.js
 *
 * Creates the `urls` table in PostgreSQL if it doesn't exist.
 * Run once before starting the app:
 *   npm run db:migrate
 */
require('dotenv').config();
const { query, disconnect } = require('../src/config/db');

async function migrate() {
  console.log('\n🔧 Running database migration...\n');

  await query(`
    CREATE TABLE IF NOT EXISTS urls (
      id            SERIAL PRIMARY KEY,
      short_code    VARCHAR(30)   NOT NULL UNIQUE,
      original_url  TEXT          NOT NULL,
      click_count   INTEGER       NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
      expires_at    TIMESTAMPTZ   NOT NULL
    );
  `);
  console.log('✅ Table "urls" is ready.');

  await query(`
    CREATE INDEX IF NOT EXISTS idx_urls_short_code ON urls(short_code);
  `);
  console.log('✅ Index on short_code is ready.');

  await disconnect();
  console.log('\n🎉 Migration complete!\n');
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err.message);
  process.exit(1);
});
