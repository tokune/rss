import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseRssFeed, fetchRssFeed } from './rss';

describe('RSS Parser', () => {
  describe('parseRssFeed', () => {
    it('should parse RSS 2.0 feed', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <title>Test Feed</title>
            <item>
              <guid>123</guid>
              <title>Test Article</title>
              <link>https://example.com/article</link>
              <description>Article summary</description>
              <pubDate>Mon, 01 Jan 2024 12:00:00 GMT</pubDate>
            </item>
          </channel>
        </rss>`;

      const result = parseRssFeed(xml);

      expect(result.title).toBe('Test Feed');
      expect(result.items).toHaveLength(1);
      expect(result.items[0].guid).toBe('123');
      expect(result.items[0].title).toBe('Test Article');
      expect(result.items[0].link).toBe('https://example.com/article');
    });

    it('should parse Atom feed', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <title>Atom Feed</title>
          <entry>
            <id>urn:uuid:123</id>
            <title>Atom Entry</title>
            <link href="https://example.com/entry"/>
            <summary>Entry summary</summary>
            <published>2024-01-01T12:00:00Z</published>
          </entry>
        </feed>`;

      const result = parseRssFeed(xml);

      expect(result.title).toBe('Atom Feed');
      expect(result.items).toHaveLength(1);
      expect(result.items[0].guid).toBe('urn:uuid:123');
      expect(result.items[0].title).toBe('Atom Entry');
    });

    it('should handle multiple items', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <title>Multi Feed</title>
            <item><guid>1</guid><title>Article 1</title></item>
            <item><guid>2</guid><title>Article 2</title></item>
            <item><guid>3</guid><title>Article 3</title></item>
          </channel>
        </rss>`;

      const result = parseRssFeed(xml);

      expect(result.items).toHaveLength(3);
      expect(result.items.map((i) => i.guid)).toEqual(['1', '2', '3']);
    });

    it('should throw for unsupported format', () => {
      const xml = `<?xml version="1.0"?><html><body>Not a feed</body></html>`;

      expect(() => parseRssFeed(xml)).toThrow('Unsupported feed format');
    });
  });

  describe('fetchRssFeed', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('should fetch RSS feed content', async () => {
      const mockXml = '<rss><channel><title>Test</title></channel></rss>';
      
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(mockXml),
      });

      const result = await fetchRssFeed('https://example.com/feed.xml');

      expect(result).toBe(mockXml);
      expect(fetch).toHaveBeenCalledWith('https://example.com/feed.xml', expect.any(Object));
    });

    it('should throw on HTTP error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(fetchRssFeed('https://example.com/notfound')).rejects.toThrow(
        'Failed to fetch RSS feed: HTTP 404: Not Found'
      );
    });
  });
});
