import { XMLParser } from 'fast-xml-parser';
import type { ParsedFeed, FeedItem } from '@/types';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: true,
  trimValues: true,
});

// In local dev, use proxy to bypass workerd fetch limitations
// Set RSS_PROXY_URL=http://localhost:3456 and run: node scripts/rss-proxy.mjs
const RSS_PROXY_URL = typeof process !== 'undefined'
  ? (process.env?.RSS_PROXY_URL || '')
  : '';

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2MB

async function doFetch(url: string, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  // Use proxy in local development if available
  const fetchUrl = RSS_PROXY_URL
    ? `${RSS_PROXY_URL}/?url=${encodeURIComponent(url)}`
    : url;

  try {
    const response = await fetch(fetchUrl, {
      method: 'GET',
      headers: RSS_PROXY_URL ? {} : {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*',
        'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7',
        'Accept-Encoding': 'gzip, deflate',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
      redirect: 'follow',
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Read response body with a size limit to prevent oversized feeds from consuming resources.
 */
async function readResponseText(response: Response, maxBytes = MAX_RESPONSE_BYTES): Promise<string> {
  // If no body, return empty
  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        chunks.push(value.slice(0, value.byteLength - (totalBytes - maxBytes)));
        console.warn(`[RSS] Response truncated at ${maxBytes} bytes`);
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const decoder = new TextDecoder();
  return chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
}

export interface FetchOptions {
  /** Skip HTTPS→HTTP fallback to save subrequests (used in cron) */
  skipHttpFallback?: boolean;
}

export async function fetchRssFeed(url: string, options: FetchOptions = {}): Promise<string> {
  let lastError: Error | null = null;

  // Try original URL first
  try {
    const response = await doFetch(url);

    // HTTP 526 = Invalid SSL Certificate (Cloudflare specific)
    // Always try HTTP fallback for 526 — this is a known recoverable issue
    if (response.status === 526 && url.startsWith('https://')) {
      console.warn(`[RSS] SSL error for ${url}, trying HTTP fallback...`);
      const httpUrl = url.replace('https://', 'http://');
      const httpResponse = await doFetch(httpUrl);

      if (httpResponse.ok) {
        const text = await readResponseText(httpResponse);
        if (text && text.trim().length > 0) {
          console.log(`[RSS] HTTP fallback successful for ${url}`);
          return text;
        }
      }
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const text = await readResponseText(response);

    if (!text || text.trim().length === 0) {
      throw new Error('Empty response from feed URL');
    }

    return text;
  } catch (error) {
    lastError = error instanceof Error ? error : new Error('Unknown error');

    // If HTTPS failed, try HTTP as fallback (unless skipped)
    if (!options.skipHttpFallback && url.startsWith('https://')) {
      try {
        console.warn(`[RSS] HTTPS failed for ${url}, trying HTTP...`);
        const httpUrl = url.replace('https://', 'http://');
        const response = await doFetch(httpUrl);

        if (response.ok) {
          const text = await readResponseText(response);
          if (text && text.trim().length > 0) {
            console.log(`[RSS] HTTP fallback successful for ${url}`);
            return text;
          }
        }
      } catch {
        // HTTP fallback also failed, throw original error
      }
    }

    console.error(`[RSS] Failed to fetch ${url}:`, lastError.message);
    throw new Error(`Failed to fetch RSS feed: ${lastError.message}`);
  }
}

export function parseRssFeed(xml: string): ParsedFeed {
  const parsed = parser.parse(xml);

  // Handle RSS 2.0
  if (parsed.rss?.channel) {
    return parseRss2(parsed.rss.channel);
  }

  // Handle Atom
  if (parsed.feed) {
    return parseAtom(parsed.feed);
  }

  // Handle RSS 1.0 (RDF)
  if (parsed['rdf:RDF']) {
    return parseRdf(parsed['rdf:RDF']);
  }

  throw new Error('Unsupported feed format');
}

function parseRss2(channel: Record<string, unknown>): ParsedFeed {
  const items = normalizeArray(channel.item);

  return {
    title: String(channel.title || 'Unknown Feed'),
    items: items.map((item): FeedItem => ({
      guid: String((item.guid as Record<string, unknown>)?.['#text'] || item.guid || item.link || ''),
      title: String(item.title || ''),
      link: String(item.link || ''),
      summary: extractText(item.description),
      content: extractText(item['content:encoded'] || item.description),
      pubDate: String(item.pubDate || item['dc:date'] || ''),
    })),
  };
}

function parseAtom(feed: Record<string, unknown>): ParsedFeed {
  const entries = normalizeArray(feed.entry);

  return {
    title: extractText(feed.title),
    items: entries.map((entry): FeedItem => ({
      guid: String(entry.id || ''),
      title: extractText(entry.title),
      link: extractAtomLink(entry.link),
      summary: extractText(entry.summary || entry.content),
      content: extractText(entry.content || entry.summary),
      pubDate: String(entry.published || entry.updated || ''),
    })),
  };
}

function parseRdf(rdf: Record<string, unknown>): ParsedFeed {
  const channel = rdf.channel as Record<string, unknown> || {};
  const items = normalizeArray(rdf.item);

  return {
    title: String(channel.title || 'Unknown Feed'),
    items: items.map((item): FeedItem => ({
      guid: String(item['@_rdf:about'] || item.link || ''),
      title: String(item.title || ''),
      link: String(item.link || ''),
      summary: extractText(item.description),
      content: extractText(item['content:encoded'] || item.description),
      pubDate: String(item['dc:date'] || ''),
    })),
  };
}

function normalizeArray(value: unknown): Record<string, unknown>[] {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  return [value as Record<string, unknown>];
}

function extractText(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    return String(obj['#text'] || obj['#cdata-section'] || '');
  }
  return String(value);
}

function extractAtomLink(link: unknown): string {
  if (!link) return '';
  if (typeof link === 'string') return link;

  const links = normalizeArray(link);
  const alternateLink = links.find(
    (l) => l['@_rel'] === 'alternate' || !l['@_rel']
  );

  return String(alternateLink?.['@_href'] || links[0]?.['@_href'] || '');
}
