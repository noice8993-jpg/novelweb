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
      source: 'novelbin',
    }, this._get('nv:settings', {}));
  },
  getSource() { return this.getSettings().source === 'meio' ? 'meio' : 'novelbin'; },
  key(slug) { return this.getSource() + ':' + slug; },
  setSettings(patch) {
    const s = Object.assign(this.getSettings(), patch);
    this._set('nv:settings', s);
    return s;
  },

  // bookmarks
  getBookmarks() { return this._get('nv:bookmarks', []); },
  isBookmarked(slug) { return this.getBookmarks().some(b => b.slug === this.key(slug)); },
  addBookmark(novel) {
    const key = this.key(novel.slug);
    const list = this.getBookmarks();
    if (list.some(b => b.slug === key)) return list;
    list.unshift({ slug: key, title: novel.title, cover: novel.cover, addedAt: Date.now() });
    this._set('nv:bookmarks', list);
    return list;
  },
  removeBookmark(slug) {
    const key = this.key(slug);
    const list = this.getBookmarks().filter(b => b.slug !== key && b.slug !== slug);
    this._set('nv:bookmarks', list);
    return list;
  },

  // progress per novel
  getProgress(slug) { return this._get('nv:progress:' + this.key(slug), null); },
  saveProgress(slug, novelTitle, cover, chapterSlug, chapterTitle) {
    slug = this.key(slug);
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
