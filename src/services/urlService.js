const { nanoid } = require('nanoid');
const db = require('../config/db');
const { getRedisClient } = require('../config/redis');
const logger = require('../utils/logger');

const CACHE_TTL = parseInt(process.env.REDIS_TTL) || 3600;
const SHORT_CODE_LENGTH = parseInt(process.env.SHORT_CODE_LENGTH) || 7;
const URL_EXPIRY_DAYS = parseInt(process.env.URL_EXPIRY_DAYS) || 30;

/**
 * Create a new short URL.
 * Saves to PostgreSQL then warms the Redis cache.
 */
const createShortUrl = async (originalUrl, customAlias = null) => {
  const shortCode = customAlias || nanoid(SHORT_CODE_LENGTH);

  // If custom alias requested, check it's not taken
  if (customAlias) {
    const existing = await db.query(
      'SELECT short_code FROM urls WHERE short_code = $1',
      [customAlias]
    );
    if (existing.rows.length > 0) {
      const err = new Error(`Alias "${customAlias}" is already taken`);
      err.statusCode = 409;
      throw err;
    }
  }

  const result = await db.query(
    `INSERT INTO urls (short_code, original_url, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '${URL_EXPIRY_DAYS} days')
     RETURNING short_code, original_url, created_at, expires_at, click_count`,
    [shortCode, originalUrl]
  );

  const record = result.rows[0];

  // Warm Redis cache (non-fatal if Redis is down)
  try {
    const redis = getRedisClient();
    await redis.setex(`url:${shortCode}`, CACHE_TTL, originalUrl);
  } catch (err) {
    logger.warn('Redis cache warm failed', { shortCode, error: err.message });
  }

  logger.info('Short URL created', { shortCode, originalUrl });
  return record;
};

/**
 * Look up a short code → original URL.
 * Checks Redis first, falls back to PostgreSQL on miss.
 */
const getUrlByShortCode = async (shortCode) => {
  // 1. Try Redis cache
  try {
    const redis = getRedisClient();
    const cached = await redis.get(`url:${shortCode}`);
    if (cached) {
      logger.info('Cache HIT', { shortCode });
      return { short_code: shortCode, original_url: cached, fromCache: true };
    }
    logger.info('Cache MISS', { shortCode });
  } catch (err) {
    logger.warn('Redis read failed, using PostgreSQL', { error: err.message });
  }

  // 2. Fall back to PostgreSQL
  const result = await db.query(
    `SELECT short_code, original_url, expires_at
     FROM urls
     WHERE short_code = $1 AND expires_at > NOW()`,
    [shortCode]
  );

  if (result.rows.length === 0) return null;

  const record = result.rows[0];

  // Backfill Redis cache
  try {
    const redis = getRedisClient();
    await redis.setex(`url:${shortCode}`, CACHE_TTL, record.original_url);
  } catch (err) {
    logger.warn('Redis backfill failed', { error: err.message });
  }

  return record;
};

/**
 * Increment click counter — fire and forget, never blocks the redirect.
 */
const incrementClickCount = async (shortCode) => {
  try {
    await db.query(
      'UPDATE urls SET click_count = click_count + 1 WHERE short_code = $1',
      [shortCode]
    );
  } catch (err) {
    logger.error('Failed to increment click count', { shortCode, error: err.message });
  }
};

/**
 * Get full stats for a short code.
 */
const getUrlStats = async (shortCode) => {
  const result = await db.query(
    `SELECT short_code, original_url, click_count, created_at, expires_at
     FROM urls WHERE short_code = $1`,
    [shortCode]
  );
  return result.rows[0] || null;
};

module.exports = { createShortUrl, getUrlByShortCode, incrementClickCount, getUrlStats };
