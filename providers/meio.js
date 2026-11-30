const cheerio = require('cheerio');
const chrome = require('../lib/chrome');

const BASE = 'https://meionovels.com';
const sorts = { hot: 'populer', latest: 'terbaru', popular: 'dibaca', rating: 'rating', az: 'az' };
exports.id = 'meio';
exports.cover = url => '/api/cover/' + encodeURIComponent(url);

function novelSlug(href) {
  try { return new URL(href, BASE).pathname.match(/^\/novel\/([^/]+)\/?$/)?.[1]; } catch { return null; }
}
function chapterSlug(href) {
  try { return new URL(href, BASE).pathname.match(/^\/novel\/[^/]+\/(?:mtl\/)?([^/]+)\/?$/)?.[1] || null; } catch { return null; }
}
function coverUrl(src) { return src ? exports.cover(src) : ''; }

function parseList(html) {
  const $ = cheerio.load(html);
  const items = [];
  $('main article').each((_, el) => {
    const a = $(el).find('h3 a').first();
    const slug = novelSlug(a.attr('href'));
    if (!slug) return;
    const img = $(el).find('img').first();
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    items.push({
      slug, title: a.text().trim(), cover: coverUrl(img.attr('src')),
      latestChapter: text.includes('Tamat') ? 'Tamat' : text.includes('Berjalan') ? 'Berjalan' : null,
    });
  });
  return { items, hasNext: $('a[rel=next]').length > 0 };
}

async function list(sort = 'hot', page = 1) {
  const url = sort === 'completed'
    ? `${BASE}/jelajahi?status=tamat&page=${page}`
    : `${BASE}/jelajahi?sort=${sorts[sort] || sorts.hot}&page=${page}`;
  return parseList(await chrome.fetch(url));
}
async function search(query, page = 1) {
  return parseList(await chrome.fetch(`${BASE}/jelajahi?q=${encodeURIComponent(query)}&page=${page}`));
}
async function genre(slug, page = 1) {
  const html = await chrome.fetch(`${BASE}/novel-genre/${encodeURIComponent(slug)}/?page=${page}`);
  return parseList(html);
}
async function genres() {
  const html = await chrome.fetch(BASE + '/jelajahi');
  const $ = cheerio.load(html);
  const seen = new Set();
  return $('select[name="genre"] option[value], select[name="genres[]"] option[value], a[href^="https://meionovels.com/novel-genre/"]').map((_, e) => {
    const href = $(e).attr('href');
    const slug = href ? new URL(href).pathname.split('/').filter(Boolean)[1] : $(e).attr('value');
    return { slug, name: $(e).text().trim() };
  }).get().filter(g => g.slug && g.name && !seen.has(g.slug) && seen.add(g.slug));
}

function parseDetailPage($) {
  const chapters = new Map();
  $('[data-chapter-scroll] a[href*="/novel/"]').each((_, el) => {
    const href = $(el).attr('href');
    const url = new URL(href, BASE);
    const pathname = url.pathname;
    if (!/(?:^|\/)(?:volume[-/]|chapter[-/])/.test(pathname)) return;
    const slug = chapterSlug(href);
    if (!slug) return;
    const volume = pathname.match(/\/volume-(\d+)/)?.[1];
    const chapter = $(el).find('span').first().text().replace(/\s+/g, ' ').trim();
    const suffix = $(el).find('span').eq(1).text().replace(/\s+/g, ' ').trim();
    const isMtl = pathname.match(/^\/novel\/[^/]+\/mtl\//);
    chapters.set(pathname, {
      slug: isMtl ? 'mtl:' + slug : slug,
      title: `${volume ? 'Vol. ' + volume + ' · ' : ''}${chapter}${suffix ? ' — ' + suffix : ''}${isMtl ? ' [MTL]' : ''}`,
    });
  });
  return [...chapters.values()];
}

async function fetchNovel(slug) {
  const [main, mtl] = [await chrome.fetch(`${BASE}/novel/${slug}/`), await chrome.fetch(`${BASE}/novel/${slug}/?jalur=mtl#daftar-chapter`)];
  const $ = cheerio.load(main);
  const head = $('main h1').first().parent();
  if (!$('main h1').length) { const e = new Error('Novel tidak ditemukan'); e.status = 404; throw e; }
  const img = $('main img[alt^="Cover"]').first().attr('src') || $('main img').first().attr('src');
  const text = $('main h1').first().parent().text().replace(/\s+/g, ' ');
  const status = text.match(/\b(Berjalan|Tamat|Hiatus)\b/)?.[1] || null;
  const author = $('a[href^="https://meionovels.com/novel-author/"]').first().text().trim() || null;
  const alt = head.find('span').filter((_, e) => $(e).prev().text().toLowerCase().includes('judul alternatif')).text().trim() || null;
  const chapterBlocks = parseDetailPage($);
  const mtlBlocks = parseDetailPage(cheerio.load(mtl));
  const chapters = [...chapterBlocks, ...mtlBlocks];
  return {
    slug, title: $('main h1').first().text().trim(), cover: coverUrl(img), alt, author,
    genres: head.find('a[href^="https://meionovels.com/novel-genre/"]').map((_, a) => $(a).text().trim()).get(),
    status, publishers: null, tags: [], year: null,
    synopsis: head.find('div').filter((_, d) => /DI MTL OLEH|leading-\[1\.8\]/.test($(d).attr('class') || '')).first().text().trim(),
    rating: $('[data-rating-average]').length > 0 ? parseFloat($('[data-rating-average]').text()) * 2 : null, chapters,
  };
}

function normalize(html) {
  const $ = cheerio.load(html);
  const content = $('.reader-body').first().clone();
  content.find('script,style,iframe,.notranslate,[translate="no"]').remove();
  content.find('img').each((_, img) => {
    const src = $(img).attr('src');
    if (src) $(img).attr('src', exports.cover(src));
  });
  return content.html() || '';
}
function chapterFromContent(html) {
  const body = cheerio.load(html);
  return body('h1').first().text().trim();
}
async function fetchChapter(slug, chapter) {
  const mtl = chapter.startsWith('mtl:');
  const part = mtl ? chapter.slice(4) : chapter;
  const url = `${BASE}/novel/${slug}/${mtl ? 'mtl/' : ''}${part}/`;
  const html = await chrome.fetch(url);
  const $ = cheerio.load(html);
  const body = $('.reader-body').first();
  if (!body.length) { const e = new Error('Chapter tidak ditemukan'); e.status = 404; throw e; }
  const links = $('main a[href*="/novel/"], a[href*="/novel/"]').filter((_, a) => /Chapter (?:Berikutnya|Sebelumnya)|Berikutnya|Sebelumnya/.test($(a).text()));
  const nextHref = links.filter((_, a) => /Berikutnya/.test($(a).text())).first().attr('href');
  const prevHref = links.filter((_, a) => /Sebelumnya/.test($(a).text())).first().attr('href');
  const urlSlug = href => href ? (new URL(href, BASE).pathname.includes('/mtl/') ? 'mtl:' : '') + chapterSlug(href) : null;
  return {
    novelSlug: slug, novelTitle: $('main p').first().text().split(' · ')[0].trim() || slug,
    chapterSlug: chapter, title: chapterFromContent(html), content: normalize(html),
    prev: urlSlug(prevHref), next: urlSlug(nextHref),
  };
}

exports.list = list;
exports.search = search;
exports.genre = genre;
exports.genres = genres;
exports.fetchNovel = fetchNovel;
exports.fetchChapter = fetchChapter;
