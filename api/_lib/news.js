import { TOPICS } from './config.js';

const PER_TOPIC = 8;

export function newsUrl(query) {
  const q = encodeURIComponent(`${query} when:1d`); // past day only
  return `https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" };
const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ENTITIES[e]);

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim()) : '';
};

// shortcut: regex parser for Google News' flat <item> shape; swap for a real XML parser if the feed format changes
export function parseRss(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, body]) => {
    const source = tag(body, 'source');
    let title = tag(body, 'title');
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(` - ${source}`).length);
    return { title, link: tag(body, 'link'), source, pubDate: tag(body, 'pubDate') };
  });
}

export async function fetchHeadlines(fetchImpl, { timeoutMs = 8000 } = {}) {
  const results = await Promise.allSettled(TOPICS.map(async (topic) => {
    const res = await fetchImpl(newsUrl(topic), { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
    return parseRss(await res.text());
  }));

  const seen = new Set();
  const headlines = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    let kept = 0;
    for (const h of r.value) {
      if (kept === PER_TOPIC) break;
      if (!h.title || seen.has(h.title)) continue;
      seen.add(h.title);
      headlines.push(h);
      kept++;
    }
  }
  if (headlines.length === 0) throw new Error('No news fetched from Google News');
  return headlines.map((h, i) => ({ id: `h${i + 1}`, ...h }));
}
