const request = require('supertest');

jest.mock('../src/services/urlService');
jest.mock('../src/config/db', () => ({
  query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
  disconnect: jest.fn(),
}));

const app = require('../src/app');
const urlService = require('../src/services/urlService');

describe('URL Shortener API', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('GET /health', () => {
    it('returns 200 healthy', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('healthy');
    });
  });

  describe('POST /api/urls', () => {
    it('creates a short URL and returns 201', async () => {
      urlService.createShortUrl.mockResolvedValue({
        short_code: 'abc1234',
        original_url: 'https://example.com',
        created_at: new Date().toISOString(),
        expires_at: new Date().toISOString(),
      });

      const res = await request(app).post('/api/urls').send({ url: 'https://example.com' });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.shortCode).toBe('abc1234');
      expect(res.body.data.shortUrl).toContain('abc1234');
    });

    it('returns 400 for invalid URL', async () => {
      const res = await request(app).post('/api/urls').send({ url: 'not-a-url' });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 for missing URL', async () => {
      const res = await request(app).post('/api/urls').send({});
      expect(res.statusCode).toBe(400);
    });

    it('returns 409 when alias is taken', async () => {
      const err = new Error('Alias already taken'); err.statusCode = 409;
      urlService.createShortUrl.mockRejectedValue(err);

      const res = await request(app).post('/api/urls').send({ url: 'https://example.com', customAlias: 'taken' });
      expect(res.statusCode).toBe(409);
    });
  });

  describe('GET /:shortCode', () => {
    it('redirects with 301', async () => {
      urlService.getUrlByShortCode.mockResolvedValue({ short_code: 'abc1234', original_url: 'https://example.com' });
      urlService.incrementClickCount.mockResolvedValue();

      const res = await request(app).get('/abc1234');
      expect(res.statusCode).toBe(301);
      expect(res.headers.location).toBe('https://example.com');
    });

    it('returns 404 for unknown code', async () => {
      urlService.getUrlByShortCode.mockResolvedValue(null);
      const res = await request(app).get('/unknown1');
      expect(res.statusCode).toBe(404);
    });
  });

  describe('GET /api/urls/:shortCode/stats', () => {
    it('returns stats', async () => {
      urlService.getUrlStats.mockResolvedValue({
        short_code: 'abc1234',
        original_url: 'https://example.com',
        click_count: 42,
        created_at: new Date().toISOString(),
        expires_at: new Date().toISOString(),
      });

      const res = await request(app).get('/api/urls/abc1234/stats');
      expect(res.statusCode).toBe(200);
      expect(res.body.data.clickCount).toBe(42);
    });

    it('returns 404 for unknown code', async () => {
      urlService.getUrlStats.mockResolvedValue(null);
      const res = await request(app).get('/api/urls/notexist/stats');
      expect(res.statusCode).toBe(404);
    });
  });
});
