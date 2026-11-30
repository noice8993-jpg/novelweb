const { execFileSync } = require('child_process');
const http = require('http');
const path = require('path');
const { once } = require('events');

const CDP_URL = process.env.MEIO_CDP_URL || 'http://127.0.0.1:9222';
const ADB_DEVICE = process.env.MEIO_ADB_DEVICE || '127.0.0.1:5555';
const WS_MODULE = process.env.WS_MODULE || path.join(process.env.HOME, 'node_modules', 'ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let serial = Promise.resolve();

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.on('message', data => {
      const msg = JSON.parse(data);
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      clearTimeout(waiter.timer);
      msg.error ? waiter.reject(new Error(msg.error.message)) : waiter.resolve(msg.result);
    });
    ws.on('close', () => {
      for (const waiter of this.pending.values()) { clearTimeout(waiter.timer); waiter.reject(new Error('Koneksi Chrome terputus')); }
      this.pending.clear();
    });
  }
  call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('Chrome tidak merespon')); }, 50000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
}

async function connect(url) {
  const ws = new (require(WS_MODULE))(url);
  await once(ws, 'open');
  return new CDP(ws);
}
function httpJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, r => {
      let data = '';
      r.on('data', d => data += d);
      r.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    });
    req.setTimeout(5000, () => req.destroy(new Error('Chrome DevTools tidak merespon')));
    req.on('error', reject);
  });
}

async function createPage() {
  try { execFileSync('adb', ['-s', ADB_DEVICE, 'forward', 'tcp:9222', 'localabstract:chrome_devtools_remote'], { timeout: 6000, stdio: 'ignore' }); }
  catch { throw new Error('ADB Chrome belum siap. Jalankan ulang koneksi ADB lokal.'); }
  const version = await httpJson(CDP_URL + '/json/version');
  const cdp = await connect(version.webSocketDebuggerUrl);
  const { targetId } = await cdp.call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.call('Target.attachToTarget', { targetId, flatten: true });
  await cdp.call('Page.enable', {}, sessionId);
  await cdp.call('Runtime.enable', {}, sessionId);
  return {
    cdp, sessionId,
    async close() {
      try { await cdp.call('Target.closeTarget', { targetId }); } catch {}
      cdp.ws.close();
    },
  };
}

async function fetch(url) {
  const page = await createPage();
  try {
    await page.cdp.call('Page.navigate', { url }, page.sessionId);
    for (let i = 0; i < 25; i++) {
      await sleep(2000);
      const { result } = await page.cdp.call('Runtime.evaluate', { expression: '({ title: document.title, html: document.documentElement.outerHTML })', returnByValue: true }, page.sessionId);
      if (result.value && !['Just a moment...', ''].includes(result.value.title)) return result.value.html;
    }
    const error = new Error('MeioNovel meminta verifikasi. Buka meionovels.com di Chrome HP, selesaikan verifikasinya, lalu coba lagi.');
    error.status = 503;
    throw error;
  } finally { await page.close(); }
}

async function fetchBinary(url) {
  try { execFileSync('adb', ['-s', ADB_DEVICE, 'forward', 'tcp:9222', 'localabstract:chrome_devtools_remote'], { timeout: 6000, stdio: 'ignore' }); }
  catch { return null; }
  const list = await httpJson(CDP_URL + '/json/list');
  const target = list.find(t => t.type === 'page' && t.url.startsWith('https://meionovels.com/'));
  if (!target) return null;
  const cdp = await connect(target.webSocketDebuggerUrl);
  try {
    const expression = `fetch(${JSON.stringify(url)}, {credentials:'include'}).then(async r => {const bytes=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return {ok:r.ok,status:r.status,type:r.headers.get('content-type'),data:btoa(s)}})`;
    const { result, exceptionDetails } = await cdp.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails || !result.value?.ok) return null;
    return { status: result.value.status, type: result.value.type, data: Buffer.from(result.value.data, 'base64') };
  } finally { cdp.ws.close(); }
}

function enqueue(work) { const job = serial.then(work); serial = job.catch(() => {}); return job; }
exports.fetch = url => enqueue(() => fetch(url));
exports.fetchBinary = url => enqueue(() => fetchBinary(url));
