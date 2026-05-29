const Store = {
  _get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } },
  _set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },

  // settings
  getSettings() {
    return Object.assign({
      theme: 'light',
      font: 'Georgia, serif',
      fontSize: 18,
      lineHeight: 1.7,
    }, this._get('nv:settings', {}));
  },
  setSettings(patch) {
    const s = Object.assign(this.getSettings(), patch);
    this._set('nv:settings', s);
    return s;
  },

  // bookmarks
  getBookmarks() { return this._get('nv:bookmarks', []); },
  isBookmarked(slug) { return this.getBookmarks().some(b => b.slug === slug); },
  addBookmark(novel) {
    const list = this.getBookmarks();
    if (list.some(b => b.slug === novel.slug)) return list;
    list.unshift({ slug: novel.slug, title: novel.title, cover: novel.cover, addedAt: Date.now() });
    this._set('nv:bookmarks', list);
    return list;
  },
  removeBookmark(slug) {
    const list = this.getBookmarks().filter(b => b.slug !== slug);
    this._set('nv:bookmarks', list);
    return list;
  },

  // progress per novel
  getProgress(slug) { return this._get('nv:progress:' + slug, null); },
  saveProgress(slug, novelTitle, cover, chapterSlug, chapterTitle) {
    this._set('nv:progress:' + slug, { chapterSlug, chapterTitle, updatedAt: Date.now() });
    // also push to history
    let h = this._get('nv:history', []);
    h = h.filter(x => x.slug !== slug);
    h.unshift({ slug, title: novelTitle, cover, chapterSlug, chapterTitle, updatedAt: Date.now() });
    if (h.length > 50) h.length = 50;
    this._set('nv:history', h);
  },
  getHistory() { return this._get('nv:history', []); },
  removeHistory(slug) {
    const h = this.getHistory().filter(x => x.slug !== slug);
    this._set('nv:history', h);
    localStorage.removeItem('nv:progress:' + slug);
    return h;
  },
};
