// Local RSS fetch proxy for development
// Run with: node scripts/rss-proxy.mjs

import { createServer } from 'http';

const PORT = 3456;

const server = createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const feedUrl = url.searchParams.get('url');

  if (!feedUrl) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing url parameter' }));
    return;
  }

  console.log(`[Proxy] Fetching: ${feedUrl}`);

  try {
    const response = await fetch(feedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });

    const text = await response.text();
    
    res.writeHead(response.status, {
      'Content-Type': response.headers.get('Content-Type') || 'text/xml',
    });
    res.end(text);
  } catch (error) {
    console.error(`[Proxy] Error:`, error.message);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message }));
  }
});

server.listen(PORT, () => {
  console.log(`🚀 RSS Proxy running at http://localhost:${PORT}`);
  console.log(`   Usage: http://localhost:${PORT}/?url=<feed-url>`);
});
