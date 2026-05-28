const express = require('express');
const router = express.Router();
const urlController = require('../controllers/urlController');
const { createUrlValidation, shortCodeParam } = require('../middleware/validation');
const { createUrlLimiter } = require('../middleware/rateLimiter');

router.get('/health', urlController.healthCheck);
router.post('/api/urls', createUrlLimiter, createUrlValidation, urlController.createShortUrl);
router.get('/api/urls/:shortCode/stats', shortCodeParam, urlController.getUrlStats);
// Redirect — must come last
router.get('/:shortCode', shortCodeParam, urlController.redirectToUrl);

module.exports = router;
