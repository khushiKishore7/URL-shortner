jest.mock('../src/config/db');
jest.mock('../src/config/redis');
jest.mock('nanoid', () => ({ nanoid: jest.fn(() => 'abc1234') }));

const db = require('../src/config/db');
const { getRedisClient } = require('../src/config/redis');

// Setup mock Redis client
const mockRedis = { get: jest.fn(), setex: jest.fn() };
getRedisClient.mockReturnValue(mockRedis);

const urlService = require('../src/services/urlService');

describe('URL Service', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('createShortUrl', () => {
    it('creates and returns a short URL record', async () => {
      db.query
        .mockResolvedValueOnce({ rows: [] }) // alias check - not taken
        .mockResolvedValueOnce({             // INSERT
          rows: [{
            short_code: 'abc1234',
            original_url: 'https://example.com',
            created_at: new Date().toISOString(),
            expires_at: new Date().toISOString(),
            click_count: 0,
          }],
        });
      mockRedis.setex.mockResolvedValue('OK');

      const result = await urlService.createShortUrl('https://example.com');
      expect(result.short_code).toBe('abc1234');
      expect(result.original_url).toBe('https://example.com');
    });

    it('throws 409 if custom alias is taken', async () => {
      db.query.mockResolvedValueOnce({ rows: [{ short_code: 'myalias' }] });

      await expect(
        urlService.createShortUrl('https://example.com', 'myalias')
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('succeeds even if Redis cache warming fails', async () => {
      db.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ short_code: 'abc1234', original_url: 'https://example.com', created_at: '', expires_at: '', click_count: 0 }] });
      mockRedis.setex.mockRejectedValue(new Error('Redis down'));

      const result = await urlService.createShortUrl('https://example.com');
      expect(result.short_code).toBe('abc1234');
    });
  });

  describe('getUrlByShortCode', () => {
    it('returns from cache on hit', async () => {
      mockRedis.get.mockResolvedValue('https://cached.com');

      const result = await urlService.getUrlByShortCode('abc1234');
      expect(result.fromCache).toBe(true);
      expect(result.original_url).toBe('https://cached.com');
      expect(db.query).not.toHaveBeenCalled();
    });

    it('falls back to PostgreSQL on cache miss', async () => {
      mockRedis.get.mockResolvedValue(null);
      db.query.mockResolvedValue({
        rows: [{ short_code: 'abc1234', original_url: 'https://example.com', expires_at: new Date() }],
      });

      const result = await urlService.getUrlByShortCode('abc1234');
      expect(result.original_url).toBe('https://example.com');
      expect(mockRedis.setex).toHaveBeenCalled();
    });

    it('returns null when not found', async () => {
      mockRedis.get.mockResolvedValue(null);
      db.query.mockResolvedValue({ rows: [] });

      const result = await urlService.getUrlByShortCode('notexist');
      expect(result).toBeNull();
    });
  });

  describe('incrementClickCount', () => {
    it('calls an UPDATE query', async () => {
      db.query.mockResolvedValue({});
      await urlService.incrementClickCount('abc1234');
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('click_count'), ['abc1234']);
    });

    it('does not throw on DB failure', async () => {
      db.query.mockRejectedValue(new Error('DB error'));
      await expect(urlService.incrementClickCount('abc1234')).resolves.toBeUndefined();
    });
  });
});
