const UI = {
  applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    Store.setSettings({ theme });
  },
  cycleTheme() {
    const order = ['light', 'sepia', 'dark'];
    const cur = Store.getSettings().theme;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.applyTheme(next);
  },
  bindThemeBtn() {
    const btn = document.getElementById('themeBtn');
    if (btn) btn.addEventListener('click', () => this.cycleTheme());
  },
  adultCard(manga) {
    const link = `/adultread.html?slug=${encodeURIComponent(manga.slug)}`;
    const coverUrl = manga.cover || '';
    const safeCover = coverUrl.replace(/"/g, '&quot;');
    const bgStyle = coverUrl ? `style="--cover-bg:url('${safeCover}')"` : '';
    const sub = [manga.type, manga.rating ? `⭐ ${manga.rating}` : '', '🔒 18+'].filter(Boolean).join(' ');
    return `<div class="card">
      <a href="${link}">
        <div class="cover-wrap" ${bgStyle}>
          <img class="cover" loading="lazy" src="${safeCover || ''}" alt="${escapeHtml(manga.title)}"
            onerror="this.classList.add('broken');this.closest('.cover-wrap').style.setProperty('--cover-bg','none')">
        </div>
        <div class="cardbody">
          <div class="ttl">${escapeHtml(manga.title)}</div>
          <div class="sub">${escapeHtml(sub)}</div>
        </div>
      </a>
    </div>`;
  },
  card(novel, opts = {}) {
    const link = opts.link || `/novel.html?slug=${encodeURIComponent(novel.slug)}`;
    const sub = opts.sub != null ? opts.sub : (novel.latestChapter || '');
    const rm = opts.onRemove ? `<button class="remove" data-slug="${novel.slug}" title="Hapus">✕</button>` : '';
    const coverUrl = novel.cover || '';
    const safeCover = coverUrl.replace(/"/g, '&quot;');
    const bgStyle = coverUrl ? `style="--cover-bg:url('${safeCover}')"` : '';
    return `<div class="card">
      ${rm}
      <a href="${link}">
        <div class="cover-wrap" ${bgStyle}>
          <img class="cover" loading="lazy" src="${safeCover}" alt="${escapeHtml(novel.title)}"
            onerror="this.classList.add('broken');this.src='data:image/svg+xml;utf8,&lt;svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22&gt;&lt;text x=%2250%25%22 y=%2255%25%22 font-size=%2228%22 text-anchor=%22middle%22 dominant-baseline=%22middle%22&gt;📖&lt;/text&gt;&lt;/svg&gt;';this.closest('.cover-wrap').style.setProperty('--cover-bg','none')">
        </div>
        <div class="cardbody">
          <div class="ttl">${escapeHtml(novel.title)}</div>
          <div class="sub">${escapeHtml(sub)}</div>
        </div>
      </a>
    </div>`;
  },
  skeletonGrid(n = 12) {
    let cards = '';
    for (let i = 0; i < n; i++) {
      cards += `<div class="skel-card">
        <div class="skeleton skel-cover"></div>
        <div class="skel-body">
          <div class="skeleton skel-line w-90"></div>
          <div class="skeleton skel-line w-60"></div>
        </div>
      </div>`;
    }
    return `<div class="skel-grid">${cards}</div>`;
  }
};
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
document.addEventListener('DOMContentLoaded', () => UI.bindThemeBtn());
