import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newsUrl, parseRss, fetchHeadlines } from '../api/_lib/news.js';
import { TOPICS } from '../api/_lib/config.js';

// Mirrors a real Google News RSS item (2026-12-14): title, link, guid, pubDate, escaped-HTML description, source.
const item = (title, source = 'The Times of India', link = 'https://news.google.com/rss/articles/abc?oc=5') =>
  `<item><title>${title} - ${source}</title><link>${link}</link><guid isPermaLink="false">abc</guid>` +
  `<pubDate>Sun, 13 Dec 2026 18:48:10 GMT</pubDate><description>&lt;a href="${link}"&gt;x&lt;/a&gt;</description>` +
  `<source url="https://timesofindia.indiatimes.com">${source}</source></item>`;
const feed = (...items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Google News</title>${items.join('')}</channel></rss>`;

test('parseRss decodes entities and strips source suffix', () => {
  const [h] = parseRss(feed(item('Oil &amp; gas jumps &#39;sharply&#39;')));
  assert.equal(h.title, "Oil & gas jumps 'sharply'");
  assert.equal(h.source, 'The Times of India');
  assert.equal(h.link, 'https://news.google.com/rss/articles/abc?oc=5');
  assert.equal(h.pubDate, 'Sun, 13 Dec 2026 18:48:10 GMT');
});

test('parseRss keeps a dash in the title when it is not the source suffix', () => {
  const xml = feed(item('Brent - WTI spread widens', 'Mint').replace(' - Mint</title>', '</title>'));
  assert.equal(parseRss(xml)[0].title, 'Brent - WTI spread widens');
});

test('parseRss returns [] for a feed with no items', () => {
  assert.deepEqual(parseRss(feed()), []);
});

test('newsUrl adds past-day filter and India edition', () => {
  const url = newsUrl('OPEC supply');
  assert.ok(url.startsWith('https://news.google.com/rss/search?q='));
  assert.ok(url.includes('when%3A1d') || url.includes('when:1d'));
  assert.ok(url.includes('gl=IN'));
  assert.ok(url.includes('ceid=IN:en'));
});

// Every topic answers 10 items; items 0-4 are shared by all topics, 5-9 are unique to the topic.
const overlappingFetch = (failing = () => false) => async (url) => {
  const topic = new URL(url).searchParams.get('q').replace(/ when:1d$/, '');
  if (failing(topic)) throw new Error('network down');
  const items = Array.from({ length: 10 }, (_, i) => item(i < 5 ? `Shared story ${i}` : `${topic} story ${i}`));
  return { ok: true, status: 200, text: async () => feed(...items) };
};

test('fetchHeadlines dedupes, caps 8 per topic, numbers ids', async () => {
  const hs = await fetchHeadlines(overlappingFetch());
  const titles = hs.map(h => h.title);
  assert.equal(new Set(titles).size, titles.length, 'no duplicate titles');
  assert.equal(hs.length, 8 + 5 * (TOPICS.length - 1), 'first topic capped at 8; later topics lose the 5 shared, keep their 5 unique');
  assert.deepEqual(hs.map(h => h.id), hs.map((_, i) => `h${i + 1}`));
  assert.equal(hs[0].id, 'h1');
});

test('fetchHeadlines skips a failing topic', async () => {
  const hs = await fetchHeadlines(overlappingFetch(t => t === TOPICS[0]));
  assert.ok(hs.length > 0);
  assert.ok(hs.every(h => !h.title.startsWith(TOPICS[0])));
});

test('fetchHeadlines skips a topic answering non-200', async () => {
  const fetchImpl = async (url) => {
    const topic = new URL(url).searchParams.get('q').replace(/ when:1d$/, '');
    if (topic === TOPICS[1]) return { ok: false, status: 503, text: async () => 'busy' };
    return overlappingFetch()(url);
  };
  const hs = await fetchHeadlines(fetchImpl);
  assert.ok(hs.every(h => !h.title.startsWith(TOPICS[1])));
});

test('fetchHeadlines throws when every topic fails', async () => {
  await assert.rejects(fetchHeadlines(overlappingFetch(() => true)), /No news fetched/);
});
