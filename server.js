const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const pLimit = require('p-limit');

const PORT = process.env.PORT || 3000;
const BASE = 'https://novelbin.com';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const CACHE_FILE = path.join(__dirname, 'cache.json');
const CACHE_FLUSH_MS = 15_000;
const UPSTREAM_GAP_MS = 350;
const UPSTREAM_CONCURRENCY = 2;

const SORT_MAP = {
  hot: 'top-hot-novel',
  latest: 'latest',
  completed: 'completed',
  popular: 'top-view-novel',
};

const TTL = {
  list: 10 * 60 * 1000,
  novel: 60 * 60 * 1000,
  chapter: 24 * 60 * 60 * 1000,
  desu_list: 10 * 60 * 1000,
  desu_detail: 30 * 60 * 1000,
  desu_chapter: 2 * 60 * 60 * 1000,
};

// ── Persistent cache ──────────────────────────────────────
const cache = new Map();
let cacheDirty = false;
function loadCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = fs.readFileSync(CACHE_FILE, 'utf8');
    const obj = JSON.parse(raw);
    const now = Date.now();
    let kept = 0, dropped = 0;
    for (const [k, entry] of Object.entries(obj)) {
      const ttl = TTL[entry.kind] || TTL.list;
      if (now - entry.t < ttl) { cache.set(k, entry); kept++; }
      else dropped++;
    }
    console.log(`[cache] loaded ${kept} entries (dropped ${dropped} expired)`);
  } catch (e) {
    console.warn('[cache] load failed:', e.message);
  }
}
function flushCache() {
  if (!cacheDirty) return;
  cacheDirty = false;
  const obj = Object.fromEntries(cache);
  const tmp = CACHE_FILE + '.tmp';
  fs.writeFile(tmp, JSON.stringify(obj), err => {
    if (err) { console.warn('[cache] write failed:', err.message); return; }
    fs.rename(tmp, CACHE_FILE, err2 => { if (err2) console.warn('[cache] rename failed:', err2.message); });
  });
}
function cacheGet(key, kind) {
  const hit = cache.get(key);
  if (!hit) return null;
  const ttl = TTL[kind] || TTL.list;
  if (Date.now() - hit.t > ttl) { cache.delete(key); cacheDirty = true; return null; }
  return hit.v;
}
function cacheSet(key, kind, v) {
  cache.set(key, { t: Date.now(), kind, v });
  cacheDirty = true;
  return v;
}
loadCache();
setInterval(flushCache, CACHE_FLUSH_MS).unref();
process.on('SIGINT', () => { flushCache(); process.exit(0); });
process.on('SIGTERM', () => { flushCache(); process.exit(0); });

// ── Upstream throttle ─────────────────────────────────────
const limit = pLimit(UPSTREAM_CONCURRENCY);
let lastFetchAt = 0;
async function throttledFetch(url, extraHeaders = {}) {
  return limit(async () => {
    const gap = Date.now() - lastFetchAt;
    if (gap < UPSTREAM_GAP_MS) await new Promise(r => setTimeout(r, UPSTREAM_GAP_MS - gap));
    lastFetchAt = Date.now();
    const r = await axios.get(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...extraHeaders },
      timeout: 25000,
      validateStatus: s => s < 500,
    });
    if (r.status === 404) { const e = new Error('not found'); e.status = 404; throw e; }
    if (r.status >= 400) { const e = new Error('upstream ' + r.status); e.status = 502; throw e; }
    return r.data;
  });
}

// ── Helpers ───────────────────────────────────────────────
function proxyCover(url) {
  if (!url || !url.startsWith('https://images.novelbin.com/')) return url;
  return '/api/cover/' + encodeURIComponent(url);
}
function slugFromHref(href) {
  if (!href) return null;
  const m = href.match(/\/b\/([^/?#]+)/);
  return m ? m[1] : null;
}
function chapterSlugFromHref(href) {
  if (!href) return null;
  const m = href.match(/\/b\/[^/]+\/([^/?#]+)/);
  return m ? m[1] : null;
}

function parseList(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('.list-novel .row').each((i, el) => {
    const $el = $(el);
    const a = $el.find('.novel-title a').first();
    const href = a.attr('href');
    const slug = slugFromHref(href);
    if (!slug) return;
    const img = $el.find('img').first();
    let rawCover = img.attr('src') || img.attr('data-src') || `https://images.novelbin.com/novel/${slug}.jpg`;
    // upstream sering kasih thumbnail crop (novel_200_89) — pakai versi full agar cover utuh
    rawCover = rawCover.replace('/novel_200_89/', '/novel/');
    out.push({
      slug,
      title: (a.attr('title') || a.text()).trim(),
      cover: proxyCover(rawCover),
      latestChapter: $el.find('.chr-text').first().text().trim() || null,
    });
  });
  let hasNext = false;
  $('ul.pagination a').each((i, el) => {
    const t = $(el).text().trim().toLowerCase();
    if (t === 'next' || t === '»' || t === '>') hasNext = true;
  });
  return { items: out, hasNext };
}

async function fetchNovelDetail(slug) {
  const html = await throttledFetch(`${BASE}/b/${slug}`);
  const $ = cheerio.load(html);
  const title = $('h3.title').first().text().trim() || $('h1').first().text().trim();
  if (!title) { const e = new Error('not found'); e.status = 404; throw e; }
  const bookImg = $('.book img').first();
  const rawCover = bookImg.attr('src') || bookImg.attr('data-src') || `https://images.novelbin.com/novel/${slug}.jpg`;
  const cover = proxyCover(rawCover);

  const meta = { alt: null, author: null, genres: [], status: null, publishers: null, tags: [], year: null };
  $('.info-meta li, .info li').each((i, el) => {
    const $el = $(el);
    const label = $el.find('h3').text().trim().toLowerCase() || $el.children().first().text().trim().toLowerCase();
    const text = $el.text().replace(/\s+/g, ' ').trim();
    if (/alternative/.test(label)) meta.alt = text.replace(/^[^:]*:\s*/, '');
    else if (/author/.test(label)) meta.author = $el.find('a').map((i, a) => $(a).text().trim()).get().join(', ') || text.replace(/^[^:]*:\s*/, '');
    else if (/genre/.test(label)) meta.genres = $el.find('a').map((i, a) => $(a).text().trim()).get();
    else if (/status/.test(label)) meta.status = $el.find('a').first().text().trim() || text.replace(/^[^:]*:\s*/, '');
    else if (/publisher/.test(label)) meta.publishers = text.replace(/^[^:]*:\s*/, '');
    else if (/tag/.test(label)) meta.tags = $el.find('a').map((i, a) => $(a).text().trim()).get();
    else if (/year/.test(label)) meta.year = text.replace(/^[^:]*:\s*/, '');
  });

  const synopsis = $('.desc-text').first().text().trim() || $('#tab-description .desc-text').first().text().trim();
  let rating = null;
  const ratingTxt = $('.small em').first().text() || $('.small strong').first().text();
  const rm = ratingTxt.match(/([\d.]+)/);
  if (rm) rating = parseFloat(rm[1]);

  let chapters = [];
  try {
    const chHtml = await throttledFetch(`${BASE}/ajax/chapter-archive?novelId=${slug}`, { 'X-Requested-With': 'XMLHttpRequest', 'Referer': `${BASE}/b/${slug}` });
    const $$ = cheerio.load(chHtml);
    $$('a').each((i, el) => {
      const href = $$(el).attr('href');
      const cslug = chapterSlugFromHref(href);
      if (!cslug) return;
      chapters.push({ slug: cslug, title: ($$(el).attr('title') || $$(el).text()).trim() });
    });
  } catch {}

  return { slug, title, cover, ...meta, synopsis, rating, chapters };
}

async function fetchChapter(slug, chapter) {
  const html = await throttledFetch(`${BASE}/b/${slug}/${chapter}`);
  const $ = cheerio.load(html);
  const title = $('h2 .chr-text').first().text().trim() || $('.chr-text').first().text().trim() || $('h2').first().text().trim();
  const $content = $('#chr-content').clone();
  $content.find([
    'script', 'style', 'noscript', 'iframe', 'ins', 'embed', 'object',
    '.adsbygoogle', '.ads', '.ad', '.js-ad-slot',
    '[class*="ads"]', '[class*="ad-"]', '[class*="-ad"]',
    '[id*="adsense"]', '[id*="ad-"]', '[id*="-ad"]',
    '[id="frame"]',
    '[data-ad-slot]', '[data-aa]',
  ].join(', ')).remove();
  $content.find('p, div').each((i, el) => {
    const t = $(el).text().toLowerCase();
    if (t.includes('novelbin') || t.includes('novel bin') ||
        t.includes('a-ads') || t.includes('aads') ||
        t.includes('begin aads') || /support.*on.*(patreon|ko-fi|kofi)/i.test(t)) {
      $(el).remove();
    }
  });
  // hapus comment HTML
  $content.contents().filter(function() { return this.type === 'comment'; }).remove();
  const contentHtml = $content.html() ? $content.html().trim() : '';
  const nextHref = $('a:contains("Next Chapter")').attr('href') || $('#next_chap').attr('href');
  const prevHref = $('a:contains("Prev Chapter")').attr('href') || $('#prev_chap').attr('href');
  const next = nextHref && !nextHref.startsWith('javascript') ? chapterSlugFromHref(nextHref) : null;
  const prev = prevHref && !prevHref.startsWith('javascript') ? chapterSlugFromHref(prevHref) : null;

  let novelTitle = slug;
  $('ol.breadcrumb a, .breadcrumb a').each((i, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/\/b\/([^/]+)\/?$/);
    if (m && m[1] === slug) novelTitle = $(el).text().trim() || novelTitle;
  });
  return { novelSlug: slug, novelTitle, chapterSlug: chapter, title, content: contentHtml, prev, next };
}

// ── Routes ────────────────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    if (/\.(css|js|html)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  },
}));

app.get('/api/list', async (req, res) => {
  try {
    const sort = SORT_MAP[req.query.sort] || SORT_MAP.hot;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const key = `list:${sort}:${page}`;
    const cached = cacheGet(key, 'list');
    if (cached) return res.json(cached);
    const data = parseList(await throttledFetch(`${BASE}/sort/${sort}?page=${page}`));
    res.json(cacheSet(key, 'list', data));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.get('/api/genre/:slug', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const key = `genre:${req.params.slug}:${page}`;
    const cached = cacheGet(key, 'list');
    if (cached) return res.json(cached);
    const data = parseList(await throttledFetch(`${BASE}/genre/${req.params.slug}?page=${page}`));
    res.json(cacheSet(key, 'list', data));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.get('/api/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ items: [], hasNext: false });
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const key = `search:${q}:${page}`;
    const cached = cacheGet(key, 'list');
    if (cached) return res.json(cached);
    const data = parseList(await throttledFetch(`${BASE}/search?keyword=${encodeURIComponent(q)}&page=${page}`));
    res.json(cacheSet(key, 'list', data));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.get('/api/genres', (req, res) => {
  const genres = [
    'action','adventure','anime-&-comics','comedy','drama','eastern','fan-fiction','fantasy','game',
    'gender-bender','harem','historical','horror','isekai','josei','litrpg','magic','magical-realism',
    'martial-arts','mature','mecha','military','modern-life','mystery','other','psychological',
    'reincarnation','romance','school-life','sci-fi','seinen','shoujo','shoujo-ai','shounen','shounen-ai',
    'slice-of-life','smut','sports','supernatural','system','thriller','tragedy','urban','video-games',
    'war','wuxia','xianxia','xuanhuan','yaoi','yuri'
  ].map(s => ({ slug: s, name: s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }));
  res.json(genres);
});

app.get('/api/novel/:slug', async (req, res) => {
  try {
    const key = `novel:${req.params.slug}`;
    const cached = cacheGet(key, 'novel');
    if (cached) return res.json(cached);
    res.json(cacheSet(key, 'novel', await fetchNovelDetail(req.params.slug)));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.get('/api/novel/:slug/:chapter', async (req, res) => {
  try {
    const { slug, chapter } = req.params;
    const key = `chap:${slug}:${chapter}`;
    const cached = cacheGet(key, 'chapter');
    let data = cached;
    if (!data) {
      data = await fetchChapter(slug, chapter);
      cacheSet(key, 'chapter', data);
    }
    res.json(data);

    // Prefetch next chapter (fire & forget)
    if (data.next) {
      const nextKey = `chap:${slug}:${data.next}`;
      if (!cacheGet(nextKey, 'chapter')) {
        setImmediate(() => {
          fetchChapter(slug, data.next)
            .then(d => cacheSet(nextKey, 'chapter', d))
            .catch(() => {});
        });
      }
    }
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

// Image proxy — bypass referrer/hotlink blocks
app.get('/api/cover/:url', async (req, res) => {
  try {
    const imgUrl = decodeURIComponent(req.params.url);
    if (!imgUrl.startsWith('https://images.novelbin.com/')) {
      return res.status(400).json({ error: 'invalid domain' });
    }
    const r = await axios.get(imgUrl, {
      headers: { 'User-Agent': UA, 'Referer': BASE + '/' },
      responseType: 'arraybuffer',
      timeout: 15000,
    });
    const ct = r.headers['content-type'] || 'image/jpeg';
    res.set('Content-Type', ct);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(r.data);
  } catch {
    res.status(404).send('');
  }
});

// ── 18+ / Doujindesu ──────────────────────────────────────
const { desuGet, mapItem } = require('./lib/doujindesu');
const DESU_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

app.get('/api/18plus', async (req, res) => {
  try {
    const offset = Math.max(0, parseInt(req.query.offset) || 0);
    const limit = Math.min(40, parseInt(req.query.limit) || 20);
    const params = new URLSearchParams({ offset: String(offset), limit: String(limit) });
    for (const k of ['search', 'type', 'status', 'genre']) {
      const v = (req.query[k] || '').trim();
      if (v) params.set(k, v);
    }
    const sort = (req.query.sort || '').trim();
    const key = `desu_list:${params}:${sort}`;
    const cached = cacheGet(key, 'desu_list');
    if (cached) return res.json(cached);
    let items = await desuGet(`manga?${params}`);
    if (sort === 'popular') items = [...items].sort((a, b) => (b.views || 0) - (a.views || 0));
    else if (sort === 'rating') items = [...items].sort((a, b) => (b.rating || 0) - (a.rating || 0));
    const hasNext = items.length >= limit;
    res.json(cacheSet(key, 'desu_list', { items: items.map(mapItem), hasNext }));
  } catch (e) {
    const status = e.status || 500;
    res.status(status).json({ error: e.message, retry: status >= 500 });
  }
});

app.get('/api/18plus/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const key = `desu:${slug}`;
    const cached = cacheGet(key, 'desu_detail');
    if (cached) return res.json(cached);
    const d = await desuGet(`manga/${encodeURIComponent(slug)}`);
    const out = {
      slug: d.slug,
      title: d.title,
      cover: d.cover_url,
      banner: d.banner_url || null,
      alt: d.alt_titles || null,
      status: d.status,
      type: d.type,
      rating: d.rating,
      views: d.views,
      genres: (d.manga_genres || []).map(g => ({ slug: g.genres.slug, name: g.genres.name })),
      chapters: (d.chapters || []).map(c => ({ id: c.id, number: c.chapter_number, title: c.title ? c.title : ('Ch. ' + c.chapter_number) })),
    };
    res.json(cacheSet(key, 'desu_detail', out));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.get('/api/18plus-chapter/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const key = `desu_ch:${id}`;
    const cached = cacheGet(key, 'desu_chapter');
    if (cached) return res.json(cached);
    const d = await desuGet(`chapters/${encodeURIComponent(id)}`);
    const out = {
      id: d.id,
      number: d.chapter_number,
      title: d.title,
      mangaTitle: d.manga_title,
      mangaSlug: d.manga_slug,
      images: d.content_urls || [],
      next: d.next_id,
      prev: d.prev_id,
      download: d.download_link || null,
    };
    res.json(cacheSet(key, 'desu_chapter', out));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

// Image proxy for amz-ch.desu.pics (requires Referer) + pic.desu.xxx covers
app.get('/api/18plus-img', async (req, res) => {
  try {
    const imgUrl = (req.query.u || '').toString();
    if (!/^https:\/\/(amz-ch\.desu\.pics|pic\.desu\.xxx)\//.test(imgUrl)) {
      return res.status(400).json({ error: 'invalid domain' });
    }
    const r = await axios.get(imgUrl, {
      headers: { 'User-Agent': DESU_UA, Referer: 'https://doujin.desu.xxx/' },
      responseType: 'arraybuffer',
      timeout: 20000,
    });
    res.set('Content-Type', r.headers['content-type'] || 'image/webp');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(r.data);
  } catch {
    res.status(404).send('');
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true, cacheSize: cache.size }));

app.listen(PORT, () => console.log(`novelweb on http://localhost:${PORT}`));
