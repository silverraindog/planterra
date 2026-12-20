import { ProjectIdea } from '../types/project';

export interface WebImageCandidate {
  imageUrl: string;
  sourceUrl: string;
  title: string;
  credit: string;
  width: number;
  height: number;
  queryUsed: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function sanitizeIdeaImageUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }
  return '';
}

export function sanitizeExternalLink(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid links
  }
  return undefined;
}

function stripHtmlTags(raw: unknown): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildQueryCandidates(rawQuery: string): string[] {
  const words = rawQuery
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  const candidates: string[] = [];
  if (words.length >= 1) {
    candidates.push(words.slice(0, 4).join(' '));
  }
  if (words.length >= 3) {
    candidates.push(words.slice(0, 2).join(' '));
  }
  if (words.length >= 2) {
    candidates.push(words[0]);
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

async function fetchWikimediaRasterImages(query: string, limit: number): Promise<WebImageCandidate[]> {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6' +
    `&gsrsearch=${encodeURIComponent(query)}` +
    `&gsrlimit=${Math.min(16, Math.max(limit * 2, 6))}` +
    '&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=960&format=json&origin=*';

  const res = await fetch(url, {
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            descriptionurl?: string;
            mime?: string;
            width?: number;
            height?: number;
            extmetadata?: {
              Artist?: { value?: string };
              LicenseShortName?: { value?: string };
              ObjectName?: { value?: string };
            };
          }>;
        }
      >;
    };
  };

  const pages = Object.values(data?.query?.pages || {});
  const results: WebImageCandidate[] = [];

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !info.mime || !ALLOWED_IMAGE_MIMES.has(info.mime.toLowerCase())) continue;
    const width = Number(info.width) || 0;
    const height = Number(info.height) || 0;
    if (width > 0 && width < 320) continue;

    const imageUrl = sanitizeIdeaImageUrl(info.thumburl || info.url);
    const sourceUrl = sanitizeExternalLink(info.descriptionurl || info.url) || imageUrl;
    if (!imageUrl) continue;

    const cleanTitle =
      stripHtmlTags(info.extmetadata?.ObjectName?.value) ||
      String(page.title || '')
        .replace(/^File:/i, '')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim() ||
      query;

    const artist = stripHtmlTags(info.extmetadata?.Artist?.value);
    const license = stripHtmlTags(info.extmetadata?.LicenseShortName?.value);
    const creditParts = ['Wikimedia Commons', artist ? artist.slice(0, 48) : '', license].filter(Boolean);

    results.push({
      imageUrl,
      sourceUrl,
      title: cleanTitle.slice(0, 100),
      credit: creditParts.join(' · '),
      width,
      height,
      queryUsed: query,
    });

    if (results.length >= limit) break;
  }

  return results;
}

/**
 * Searches real photography & illustrations from the internet (Wikimedia Commons API)
 * with automatic progressive keyword fallback so multi-word queries reliably return verified images.
 */
export async function searchInternetImagesClient(
  query: string,
  limit = 6,
): Promise<WebImageCandidate[]> {
  const candidates = buildQueryCandidates(query);
  for (const q of candidates) {
    try {
      const hits = await fetchWikimediaRasterImages(q, limit);
      if (hits.length > 0) return hits;
    } catch {
      // Try next simplified query
    }
  }
  return [];
}

export function deriveFallbackImageQuery(name: string, category: string): string {
  const combined = `${category} ${name}`.toLowerCase();
  if (combined.includes('solar') || combined.includes('battery') || combined.includes('inverter')) return 'solar panels roof';
  if (combined.includes('pond') || combined.includes('aquatic') || combined.includes('waterfall')) return 'garden pond water';
  if (combined.includes('greenhouse')) return 'greenhouse garden';
  if (combined.includes('shed') || combined.includes('pergola') || combined.includes('deck') || combined.includes('wood') || combined.includes('carpentry')) return 'wooden pergola garden';
  if (combined.includes('rainwater') || combined.includes('greywater')) return 'rainwater harvesting tank';
  if (combined.includes('garden') || combined.includes('raised bed') || combined.includes('compost')) return 'raised bed garden';
  const words = `${name} ${category}`
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 2);
  return words.join(' ') || 'workshop garden design';
}

export function buildCuratedFallbackIdea(query: string, index: number): ProjectIdea {
  return {
    id: `idea-${Date.now()}-${index}`,
    title: `${query} Concept ${index + 1}`,
    description: `Visual design exploration and layout inspiration centered around ${query}.`,
    imageUrl: '',
    searchQuery: query,
    source: 'curated',
    tags: query.split(/\s+/).filter(Boolean).slice(0, 3),
    createdAt: new Date().toISOString(),
  };
}
