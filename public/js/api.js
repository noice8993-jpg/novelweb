const API = {
  async get(path) {
    const r = await fetch(path);
    if (!r.ok) {
      let msg = 'Request gagal';
      try { const j = await r.json(); msg = j.error || msg; } catch {}
      throw new Error(msg + ' (' + r.status + ')');
    }
    return r.json();
  },
  list(sort = 'hot', page = 1) { return this.get(`/api/list?sort=${sort}&page=${page}`); },
  genre(slug, page = 1) { return this.get(`/api/genre/${encodeURIComponent(slug)}?page=${page}`); },
  search(q, page = 1) { return this.get(`/api/search?q=${encodeURIComponent(q)}&page=${page}`); },
  genres() { return this.get('/api/genres'); },
  novel(slug) { return this.get(`/api/novel/${encodeURIComponent(slug)}`); },
  chapter(slug, ch) { return this.get(`/api/novel/${encodeURIComponent(slug)}/${encodeURIComponent(ch)}`); },
  adultList(offset = 0, opts = {}) {
    const p = new URLSearchParams({ offset });
    for (const k of ['search', 'type', 'status', 'genre', 'sort']) {
      if (opts[k]) p.set(k, opts[k]);
    }
    return this.get('/api/18plus?' + p.toString());
  },
  adultNovel(slug) { return this.get(`/api/18plus/${encodeURIComponent(slug)}`); },
  adultChapter(id) { return this.get(`/api/18plus-chapter/${encodeURIComponent(id)}`); },
};
