// Doujindesu (doujin.desu.xxx) API scraper — decrypts _enc_resp_ payloads
const SALT = 'doujindesu-scrapers-cannot-read-this-super-secret-salt-2026-v2';
const BUCKET_MS = 3600000;
const BASE = 'https://doujin.desu.xxx';
const axios = require('axios');

const DESU_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function keygen(bucket) {
  const s = `${SALT}_${bucket}`;
  let r = 0;
  for (let i = 0; i < s.length; i++) r = (r << 5) - r + s.charCodeAt(i) | 0;
  let c = Math.abs(r) || 123456789;
  let out = '';
  for (let i = 0; i < 32; i++) {
    c = (c * 1664525 + 1013904223) % 4294967296;
    out += String.fromCharCode(33 + c % 93);
  }
  return out;
}

function decryptHex(hex, key) {
  const data = Buffer.from(hex, 'hex');
  let l = 42;
  let raw = '';
  for (let m = 0; m < data.length; m++) {
    const b = data[m];
    const v = b ^ key.charCodeAt(m % key.length) ^ (m * 13) ^ l;
    l = (l + b) % 256;
    raw += String.fromCharCode(v & 255);
  }
  // replicate decodeURIComponent
  let esc = '';
  for (const ch of raw) {
    const code = ch.codePointAt(0);
    if (code >= 0x20 && code <= 0x7e) esc += ch;
    else esc += '%' + code.toString(16).toUpperCase().padStart(2, '0');
  }
  return decodeURIComponent(esc);
}

function tryDecrypt(enc) {
  const bucket = Math.floor(Date.now() / BUCKET_MS);
  for (const b of [bucket, bucket - 1, bucket + 1]) {
    try { return JSON.parse(decryptHex(enc, keygen(b))); } catch {}
  }
  return null;
}

async function desuGet(path, attempt = 1) {
  let r;
  try {
    r = await axios.get(`${BASE}/api/${path}`, {
      headers: {
        'User-Agent': DESU_UA,
        Referer: 'https://doujin.desu.xxx/',
        Origin: 'https://doujin.desu.xxx',
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      timeout: 12000,
      validateStatus: () => true,
    });
  } catch (e) {
    if (attempt < 3) {
      await new Promise(res => setTimeout(res, 600 * attempt));
      return desuGet(path, attempt + 1);
    }
    const err = new Error('upstream unreachable');
    err.status = 502;
    throw err;
  }
  if (r.status === 404) { const e = new Error('not found'); e.status = 404; throw e; }
  if (r.status >= 400 || (r.data && typeof r.data !== 'object')) {
    if (attempt < 3 && (r.status === 503 || r.status === 429 || r.status >= 500)) {
      await new Promise(res => setTimeout(res, 700 * attempt));
      return desuGet(path, attempt + 1);
    }
    const e = new Error('upstream ' + r.status);
    e.status = r.status >= 500 ? 502 : r.status;
    throw e;
  }
  const body = r.data;
  if (body && body._enc_resp_) {
    const d = tryDecrypt(body._enc_resp_);
    if (d === null) {
      if (attempt < 3) return desuGet(path, attempt + 1);
      const e = new Error('decrypt failed'); e.status = 502; throw e;
    }
    return d;
  }
  return body;
}

function mapItem(m) {
  return {
    slug: m.slug,
    title: m.title,
    cover: m.cover_url || null,
    status: m.status,
    type: m.type,
    rating: m.rating,
    views: m.views,
    updatedAt: m.updated_at,
    latestChapter: m.chapters && m.chapters.length
      ? 'Ch. ' + (m.chapters[m.chapters.length - 1].chapter_number)
      : null,
  };
}

module.exports = { desuGet, mapItem };
