(() => {
  function emptyState(icon, text) {
    return `<div class="empty-state"><div class="icon">${icon}</div>${text}</div>`;
  }
  function renderHistory() {
    const list = Store.getHistory();
    const el = document.getElementById('historyList');
    if (!list.length) { el.outerHTML = emptyState('📖', 'Belum ada riwayat baca. Mulai baca novel untuk melihat di sini.'); return; }
    el.innerHTML = list.map(h => UI.card({
      slug: h.slug, title: h.title, cover: h.cover,
    }, {
      link: `/read.html?novel=${encodeURIComponent(h.slug)}&chapter=${encodeURIComponent(h.chapterSlug)}`,
      sub: '▶ ' + (h.chapterTitle || h.chapterSlug),
      onRemove: true,
    })).join('');
    el.querySelectorAll('.remove').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      Store.removeHistory(b.dataset.slug); renderHistory();
    }));
  }
  function renderBookmarks() {
    const list = Store.getBookmarks();
    const el = document.getElementById('bookmarkList');
    if (!list.length) { el.outerHTML = emptyState('☆', 'Belum ada bookmark. Tekan tombol "Bookmark" di halaman novel.'); return; }
    el.innerHTML = list.map(b => UI.card(b, { onRemove: true, sub: '★ Bookmark' })).join('');
    el.querySelectorAll('.remove').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      Store.removeBookmark(b.dataset.slug); renderBookmarks();
    }));
  }
  renderHistory();
  renderBookmarks();
})();
