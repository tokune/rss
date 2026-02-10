import { Hono } from 'hono';
import type { Env } from '@/types';

const proxy = new Hono<{ Bindings: Env }>();

// GET /api/proxy-image - Proxy images to bypass hotlink protection
proxy.get('/image', async (c) => {
  const url = c.req.query('url');

  if (!url) {
    return c.json({ error: 'URL parameter required' }, 400);
  }

  try {
    // Validate URL
    const imageUrl = new URL(url);
    if (!['http:', 'https:'].includes(imageUrl.protocol)) {
      return c.json({ error: 'Invalid protocol' }, 400);
    }

    // Check cache first
    const cacheKey = `img:${url}`;
    const cached = await c.env.KV.get(cacheKey, 'arrayBuffer');
    if (cached) {
      return new Response(cached, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // Fetch the image with spoofed headers
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': imageUrl.origin,
        'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });

    if (!response.ok) {
      return c.json({ error: 'Failed to fetch image' }, 502);
    }

    const contentType = response.headers.get('Content-Type') || 'image/jpeg';
    
    // Only proxy actual images
    if (!contentType.startsWith('image/')) {
      return c.json({ error: 'Not an image' }, 400);
    }

    const imageData = await response.arrayBuffer();

    // Cache the image (max 1MB)
    if (imageData.byteLength < 1024 * 1024) {
      await c.env.KV.put(cacheKey, imageData, { expirationTtl: 86400 });
    }

    return new Response(imageData, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (error) {
    console.error('Image proxy failed:', error);
    return c.json({ error: 'Failed to proxy image' }, 500);
  }
});

export { proxy };
