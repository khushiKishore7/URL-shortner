const { body, param } = require('express-validator');

const createUrlValidation = [
  body('url')
    .notEmpty().withMessage('URL is required')
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Must be a valid HTTP or HTTPS URL')
    .isLength({ max: 2048 }).withMessage('URL must be under 2048 characters'),

  body('customAlias')
    .optional()
    .isAlphanumeric().withMessage('Custom alias must contain only letters and numbers')
    .isLength({ min: 3, max: 30 }).withMessage('Custom alias must be 3–30 characters'),
];

const shortCodeParam = [
  param('shortCode')
    .notEmpty().withMessage('Short code is required')
    .isLength({ min: 3, max: 30 }).withMessage('Invalid short code'),
];

module.exports = { createUrlValidation, shortCodeParam };
