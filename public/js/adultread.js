(async () => {
  const params = new URLSearchParams(location.search);
  const slug = params.get('slug');
  const chId = params.get('ch');
  const root = document.getElementById('adultPage');
  if (localStorage.getItem('nv:adult18') !== 'yes') { location.replace('/adult.html'); return; }
  if (!slug) { root.innerHTML = '<div class="error">Slug tidak ditemukan.</div>'; return; }

  root.innerHTML = '<div class="loading">Memuat...</div>';
  let n;
  try { n = await API.adultNovel(slug); }
  catch (e) { root.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`; return; }

  if (!chId) {
    const cover = n.cover ? `/api/18plus-img?u=${encodeURIComponent(n.cover)}` : '';
    const firstCh = (n.chapters && n.chapters[0]) ? n.chapters[0].id : null;
    root.innerHTML = `
      <div class="novel-head fade-in">
        <img class="cover" src="${cover}" alt="" onerror="this.style.visibility='hidden'">
        <div>
          <h1>${escapeHtml(n.title)}</h1>
          ${n.alt ? `<div class="meta"><b>Alt</b> ${escapeHtml(n.alt)}</div>` : ''}
          <div class="meta"><b>Type</b> ${escapeHtml(n.type || '-')} · <b>Status</b> ${escapeHtml(n.status || '-')}</div>
          ${n.rating ? `<div class="meta"><b>Rating</b> ⭐ ${n.rating}</div>` : ''}
          ${n.genres && n.genres.length ? `<div class="meta"><b>Genre</b> ${n.genres.map(g => escapeHtml(g.name)).join(' · ')}</div>` : ''}
          <span class="badge18">18+ Konten Dewasa</span>
          <div class="actions">${firstCh
            ? `<a class="btn gold" href="/adultread.html?slug=${encodeURIComponent(slug)}&ch=${encodeURIComponent(firstCh)}">📖 Mulai Baca</a>`
            : ''}</div>
        </div>
      </div>
      <div class="chapter-list fade-in">
        <h2>📑 Daftar Chapter <span style="font-weight:400;color:var(--muted);font-size:14px">(${(n.chapters || []).length})</span></h2>
        <ul class="chapter-ul">
          ${(n.chapters || []).map(c =>
            `<li><a href="/adultread.html?slug=${encodeURIComponent(slug)}&ch=${encodeURIComponent(c.id)}">${escapeHtml(c.title || ('Ch. ' + c.number))}</a></li>`
          ).join('') || '<li style="color:var(--muted);padding:8px">Belum ada chapter.</li>'}
        </ul>
      </div>`;
    return;
  }

  // Reader mode
  let c;
  try { c = await API.adultChapter(chId); }
  catch (e) { root.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`; return; }

  const proxy = u => u ? `/api/18plus-img?u=${encodeURIComponent(u)}` : '';
  const navBtn = (id, label) => id
    ? `<a class="btn" href="/adultread.html?slug=${encodeURIComponent(slug)}&ch=${encodeURIComponent(id)}">${label}</a>`
    : `<span class="btn ghost" style="opacity:.4;pointer-events:none">${label}</span>`;

  root.innerHTML = `
    <div class="reader-head fade-in">
      <a href="/adultread.html?slug=${encodeURIComponent(slug)}">← ${escapeHtml(c.mangaTitle || slug)}</a>
      <h2>${escapeHtml(c.title || ('Ch. ' + c.number))}</h2>
      <span class="badge18">18+</span>
    </div>
    <div class="reader-pages" id="readerPages">
      ${c.images.map(u => `<img class="reader-img" loading="lazy" src="${proxy(u)}" alt="">`).join('')}
    </div>
    <div class="reader-nav">
      ${navBtn(c.prev, '‹ Prev')}
      <a class="btn ghost" href="/adultread.html?slug=${encodeURIComponent(slug)}#chapterList">📑 Index</a>
      ${navBtn(c.next, 'Next ›')}
    </div>`;
})();
