const { validationResult } = require('express-validator');
const urlService = require('../services/urlService');
const logger = require('../utils/logger');

const BASE_URL = () => process.env.BASE_URL || 'http://localhost:3000';

const createShortUrl = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
  }

  const { url, customAlias } = req.body;

  try {
    const record = await urlService.createShortUrl(url, customAlias || null);
    return res.status(201).json({
      success: true,
      data: {
        shortCode: record.short_code,
        shortUrl: `${BASE_URL()}/${record.short_code}`,
        originalUrl: record.original_url,
        createdAt: record.created_at,
        expiresAt: record.expires_at,
      },
    });
  } catch (err) {
    if (err.statusCode === 409) {
      return res.status(409).json({ success: false, message: err.message });
    }
    logger.error('Error creating short URL', { error: err.message });
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

const redirectToUrl = async (req, res) => {
  const { shortCode } = req.params;
  try {
    const record = await urlService.getUrlByShortCode(shortCode);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Short URL not found or expired' });
    }
    // Fire-and-forget analytics
    urlService.incrementClickCount(shortCode).catch(() => {});
    return res.redirect(301, record.original_url);
  } catch (err) {
    logger.error('Redirect error', { error: err.message, shortCode });
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

const getUrlStats = async (req, res) => {
  const { shortCode } = req.params;
  try {
    const record = await urlService.getUrlStats(shortCode);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Short URL not found' });
    }
    return res.status(200).json({
      success: true,
      data: {
        shortCode: record.short_code,
        shortUrl: `${BASE_URL()}/${record.short_code}`,
        originalUrl: record.original_url,
        clickCount: record.click_count,
        createdAt: record.created_at,
        expiresAt: record.expires_at,
      },
    });
  } catch (err) {
    logger.error('Stats error', { error: err.message, shortCode });
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

const healthCheck = async (req, res) => {
  // Also check DB connectivity
  try {
    await require('../config/db').query('SELECT 1');
    return res.status(200).json({ success: true, status: 'healthy', db: 'connected', timestamp: new Date().toISOString() });
  } catch {
    return res.status(503).json({ success: false, status: 'unhealthy', db: 'disconnected' });
  }
};

module.exports = { createShortUrl, redirectToUrl, getUrlStats, healthCheck };
