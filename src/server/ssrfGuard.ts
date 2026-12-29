import dns from 'node:dns/promises';
import net from 'node:net';

export const MAX_RESEARCH_FETCH_BYTES = 1_500_000;
export const MAX_RESEARCH_TEXT_CHARS = 18_000;
export const MAX_RESEARCH_REDIRECTS = 3;
export const BLOCKED_RESEARCH_HOSTS = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

export function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(ip)) return true; // link-local fe80::/10
    if (ip.startsWith('ff')) return true; // multicast
    const mappedDotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
    if (mappedDotted) return isBlockedIpv4(mappedDotted[1]);
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
    if (mappedHex) {
      const hi = Number.parseInt(mappedHex[1], 16);
      const lo = Number.parseInt(mappedHex[2], 16);
      return isBlockedIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
    }
    return false;
  }
  return true;
}

export async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Enter a valid website URL starting with https:// or http://.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// website URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_RESEARCH_HOSTS.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new Error('Private, loopback, and local network addresses are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error('Private, loopback, and local IP addresses are not permitted.');
    }
    return parsed;
  }
  const resolved = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!resolved.length) {
    throw new Error(`Could not resolve host "${hostname}".`);
  }
  for (const record of resolved) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Target host resolves to a restricted private or local network address.');
    }
  }
  return parsed;
}

export function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    });
}

export function extractReadableTextFromHtml(rawBody: string, contentType: string): { title: string; text: string } {
  if (!contentType.includes('html')) {
    const cleaned = rawBody.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_RESEARCH_TEXT_CHARS);
    return { title: '', text: cleaned };
  }

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(rawBody);
  const title = titleMatch
    ? decodeBasicHtmlEntities(titleMatch[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 180)
    : '';

  const stripped = rawBody
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|canvas|template|iframe|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/blockquote)\b[^>]*>/gi, '\n')
    .replace(/<h([1-6])\b[^>]*>/gi, '\n\n## ')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ');

  const text = decodeBasicHtmlEntities(stripped)
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_RESEARCH_TEXT_CHARS);

  return { title, text };
}

export function extractSameOriginLinks(rawHtml: string, baseUrl: URL, maxLinks: number): string[] {
  const seen = new Set<string>([baseUrl.toString().split('#')[0]]);
  const links: string[] = [];
  const skipExtRe = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|tar|gz|mp3|mp4|wav|css|js|json|xml|woff2?)$/i;
  const skipPathRe = /(?:^|\/)(?:login|logout|signin|signup|register|account|special:|edit|history|talk:|file:|category:|template:|user:|action=|veaction=)/i;

  const hrefRe = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRe.exec(rawHtml)) !== null && links.length < maxLinks) {
    const rawHref = decodeBasicHtmlEntities((match[1] || match[2] || match[3] || '').trim());
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('javascript:')) {
      continue;
    }
    try {
      const candidate = new URL(rawHref, baseUrl);
      if (candidate.protocol !== 'http:' && candidate.protocol !== 'https:') continue;
      if (candidate.origin !== baseUrl.origin) continue;
      candidate.hash = '';
      if (skipExtRe.test(candidate.pathname) || skipPathRe.test(candidate.pathname + candidate.search)) {
        continue;
      }
      const normalized = candidate.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      links.push(normalized);
    } catch {
      // Skip invalid URLs
    }
  }
  return links;
}
