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
};
