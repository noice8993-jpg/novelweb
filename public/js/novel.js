(async () => {
  const slug = new URLSearchParams(location.search).get('slug');
  const root = document.getElementById('novelPage');
  if (!slug) { root.innerHTML = '<div class="error">Slug tidak ditemukan.</div>'; return; }

  // Skeleton
  root.innerHTML = `
    <div class="novel-head">
      <div class="skeleton" style="width:100%;aspect-ratio:2/3;border-radius:var(--radius-sm)"></div>
      <div>
        <div class="skeleton skel-line" style="height:32px;width:70%;margin-bottom:14px"></div>
        <div class="skeleton skel-line" style="height:14px;width:90%;margin-bottom:8px"></div>
        <div class="skeleton skel-line" style="height:14px;width:60%;margin-bottom:8px"></div>
        <div class="skeleton skel-line" style="height:14px;width:80%;margin-bottom:8px"></div>
        <div class="skeleton skel-line" style="height:40px;width:160px;margin-top:20px;border-radius:999px"></div>
      </div>
    </div>`;

  let n;
  try { n = await API.novel(slug); }
  catch (e) { root.innerHTML = `<div class="error">${e.message}</div>`; return; }

  const progress = Store.getProgress(slug);
  const continueBtn = progress
    ? `<a class="btn gold" href="/read.html?novel=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(progress.chapterSlug)}">▶ Lanjut: ${escapeHtml(truncate(progress.chapterTitle || progress.chapterSlug, 40))}</a>`
    : '';
  const firstChap = (n.chapters && n.chapters[0]) ? n.chapters[0].slug : 'chapter-1';
  const isBm = Store.isBookmarked(slug);
  const chapCount = (n.chapters || []).length;

  root.innerHTML = `
    <div class="novel-head fade-in">
      <img class="cover" src="${n.cover}" alt="" onerror="this.style.visibility='hidden'">
      <div>
        <h1>${escapeHtml(n.title)}</h1>
        ${n.alt ? `<div class="meta"><b>Alt</b> ${escapeHtml(n.alt)}</div>` : ''}
        ${n.author ? `<div class="meta"><b>Author</b> ${escapeHtml(n.author)}</div>` : ''}
        ${n.status ? `<div class="meta"><b>Status</b> ${escapeHtml(n.status)}</div>` : ''}
        ${n.rating ? `<div class="meta"><b>Rating</b> ⭐ ${n.rating}/10</div>` : ''}
        ${chapCount ? `<div class="meta"><b>Chapter</b> ${chapCount.toLocaleString()}</div>` : ''}
        ${n.genres && n.genres.length ? `<div class="meta"><b>Genre</b> ${n.genres.map(escapeHtml).join(' · ')}</div>` : ''}
        <div class="actions">
          <a class="btn" href="/read.html?novel=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(firstChap)}">📖 Mulai Baca</a>
          ${continueBtn}
          <button id="bmBtn" class="btn ghost">${isBm ? '★ Bookmarked' : '☆ Bookmark'}</button>
        </div>
      </div>
    </div>

    <div class="synopsis fade-in">
      <h2>📜 Sinopsis</h2>
      <div>${escapeHtml(n.synopsis || '(tidak ada sinopsis)')}</div>
    </div>

    <div class="chapter-list fade-in">
      <h2>📑 Daftar Chapter <span style="font-weight:400;color:var(--muted);font-size:14px">(${chapCount.toLocaleString()})</span></h2>
      <input id="chapSearch" class="chapter-search" placeholder="Cari chapter...">
      <ul id="chapUl" class="chapter-ul"></ul>
    </div>
  `;

  const ul = document.getElementById('chapUl');
  function renderChaps(filter='') {
    const f = filter.trim().toLowerCase();
    const items = (n.chapters||[]).filter(c => !f || c.title.toLowerCase().includes(f) || c.slug.includes(f));
    ul.innerHTML = items.slice(0, 1000).map(c =>
      `<li><a href="/read.html?novel=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(c.slug)}">${escapeHtml(c.title)}</a></li>`
    ).join('') + (items.length > 1000 ? `<li style="color:var(--muted);padding:8px;grid-column:1/-1;text-align:center">... dan ${items.length-1000} lainnya. Pakai kotak cari di atas.</li>` : '');
  }
  renderChaps();
  document.getElementById('chapSearch').addEventListener('input', e => renderChaps(e.target.value));

  document.getElementById('bmBtn').addEventListener('click', e => {
    if (Store.isBookmarked(slug)) { Store.removeBookmark(slug); e.target.textContent = '☆ Bookmark'; }
    else { Store.addBookmark(n); e.target.textContent = '★ Bookmarked'; }
  });
})();

function truncate(s, n) { return s && s.length > n ? s.slice(0, n - 1) + '…' : s; }
