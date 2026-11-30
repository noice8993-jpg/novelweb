(() => {
  const PAGE_SIZE = 20;
  const state = { mode: 'sort', sort: 'hot', genre: null, q: null, page: 1, adultType: '' };
  const grid = document.getElementById('grid');
  const tabs = document.getElementById('sortTabs');
  const title = document.getElementById('listTitle');
  const sub = document.getElementById('listSub');
  const pageInfo = document.getElementById('pageInfo');
  const prevBtn = document.getElementById('prevPage');
  const nextBtn = document.getElementById('nextPage');

  function setActiveSortTab() {
    [...tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('active', state.mode === 'sort' && b.dataset.sort === state.sort));
  }
  function setActiveGenre(slug) {
    document.querySelectorAll('#genreList a').forEach(a => a.classList.toggle('active', a.dataset.genre === slug));
  }

  async function load() {
    grid.innerHTML = UI.skeletonGrid(12);
    setActiveSortTab();
    let data;
    try {
      if (state.mode === 'sort' && state.sort === 'adult') {
        title.textContent = '🔞 18+ Doujinshi & Manga'; sub.textContent = 'Konten dewasa';
        const offset = (state.page - 1) * PAGE_SIZE;
        data = await API.adultList(offset, { type: state.adultType || '', search: state.q || '' });
        document.getElementById('hero').style.display = 'none';
      } else {
        document.getElementById('hero').style.display = '';
        if (state.mode === 'search') { title.textContent = `Hasil pencarian`; sub.textContent = `"${state.q}"`; data = await API.search(state.q, state.page); }
        else if (state.mode === 'genre') { title.textContent = `Genre`; sub.textContent = state.genre.replace(/-/g, ' '); data = await API.genre(state.genre, state.page); }
        else {
          const labels = { hot: ['Hot Novel', 'Yang sedang populer minggu ini'], latest: ['Latest', 'Update terbaru'], completed: ['Completed', 'Sudah tamat'], popular: ['Popular', 'Paling banyak dibaca'] };
          title.textContent = labels[state.sort][0]; sub.textContent = labels[state.sort][1];
          data = await API.list(state.sort, state.page);
        }
      }
    } catch (e) {
      grid.innerHTML = `<div class="error">${e.message}</div>`;
      return;
    }
    if (!data.items.length) grid.innerHTML = '<div class="loading">Tidak ada hasil ditemukan.</div>';
    else if (state.mode === 'sort' && state.sort === 'adult') grid.innerHTML = data.items.map(UI.adultCard).join('');
    else grid.innerHTML = data.items.map(n => UI.card(n)).join('');
    pageInfo.textContent = `Halaman ${state.page}`;
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = !data.hasNext;
  }

  tabs.addEventListener('click', e => {
    const btn = e.target.closest('button[data-sort]');
    if (!btn) return;
    state.mode = 'sort'; state.sort = btn.dataset.sort; state.page = 1; state.q = null;
    document.getElementById('searchInput').value = '';
    setActiveGenre(null);
    load();
  });
  prevBtn.addEventListener('click', () => { if (state.page > 1) { state.page--; load(); window.scrollTo({top:0,behavior:'smooth'}); } });
  nextBtn.addEventListener('click', () => { state.page++; load(); window.scrollTo({top:0,behavior:'smooth'}); });

  document.getElementById('searchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('searchInput').value.trim();
    if (!q) return;
    state.q = q; state.page = 1;
    if (state.mode === 'sort' && state.sort === 'adult') {
      state.mode = 'sort'; // keep adult tab active, search within 18+
      load();
    } else {
      state.mode = 'search';
      setActiveGenre(null);
      load();
    }
  });

  // deep-link /?sort=adult
  const urlSort = new URLSearchParams(location.search).get('sort');
  if (urlSort === 'adult') {
    state.sort = 'adult'; state.page = 1;
  }
  if (urlSort && ['hot', 'latest', 'completed', 'popular', 'adult'].includes(urlSort)) {
    state.sort = urlSort;
  }

  // genres
  API.genres().then(list => {
    document.getElementById('genreList').innerHTML = list.map(g =>
      `<li><a href="#" data-genre="${g.slug}">${g.name}</a></li>`
    ).join('');
  }).catch(() => {});
  document.getElementById('genreList').addEventListener('click', e => {
    const a = e.target.closest('a[data-genre]');
    if (!a) return;
    e.preventDefault();
    state.mode = 'genre'; state.genre = a.dataset.genre; state.page = 1;
    setActiveGenre(a.dataset.genre);
    closeSidebarFn();
    load();
  });

  // ─── Hero carousel ───
  const heroEl = document.getElementById('hero');
  async function loadHero() {
    heroEl.innerHTML = `<div class="skeleton" style="width:100%;height:100%;border-radius:var(--radius)"></div>`;
    try {
      const data = await API.list('hot', 1);
      const featured = data.items.slice(0, 5);
      if (!featured.length) { heroEl.style.display='none'; return; }
      renderHero(featured);
    } catch { heroEl.style.display = 'none'; }
  }
  function renderHero(items) {
    const slides = items.map((n, i) => `
      <div class="hero-slide" style="background-image:url('${n.cover}')">
        <div class="hero-content">
          <img class="hero-cover" src="${n.cover}" alt="" onerror="this.style.visibility='hidden'">
          <div class="hero-info">
            <span class="hero-tag">★ Featured #${i+1}</span>
            <h2 class="hero-title">${escapeHtml(n.title)}</h2>
            <p class="hero-sub">${escapeHtml(n.latestChapter || 'Baca novel pilihan minggu ini')}</p>
            <a class="hero-btn" href="/novel.html?slug=${encodeURIComponent(n.slug)}">📖 Baca Sekarang →</a>
          </div>
        </div>
      </div>
    `).join('');
    const dots = items.map((_, i) => `<button data-i="${i}" class="${i===0?'on':''}" aria-label="slide ${i+1}"></button>`).join('');
    heroEl.innerHTML = `
      <div class="hero-track" id="heroTrack">${slides}</div>
      <button class="hero-nav prev" id="heroPrev">‹</button>
      <button class="hero-nav next" id="heroNext">›</button>
      <div class="hero-dots" id="heroDots">${dots}</div>
    `;
    const track = document.getElementById('heroTrack');
    const dotsEl = document.getElementById('heroDots');
    let idx = 0, timer = null;
    function go(i) {
      idx = (i + items.length) % items.length;
      track.style.transform = `translateX(-${idx*100}%)`;
      dotsEl.querySelectorAll('button').forEach((b, j) => b.classList.toggle('on', j === idx));
    }
    function next() { go(idx + 1); }
    function prev() { go(idx - 1); }
    function start() { stop(); timer = setInterval(next, 5000); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    document.getElementById('heroPrev').addEventListener('click', () => { prev(); start(); });
    document.getElementById('heroNext').addEventListener('click', () => { next(); start(); });
    dotsEl.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { go(+b.dataset.i); start(); } });
    heroEl.addEventListener('mouseenter', stop);
    heroEl.addEventListener('mouseleave', start);
    start();
  }

  // ─── Sidebar drawer toggle (mobile) ───
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const menuBtn = document.getElementById('menuBtn');
  const closeSidebar = document.getElementById('closeSidebar');
  function openSidebar() { sidebar.classList.add('open'); sidebarBackdrop.hidden = false; }
  function closeSidebarFn() { sidebar.classList.remove('open'); sidebarBackdrop.hidden = true; }
  menuBtn.addEventListener('click', openSidebar);
  closeSidebar.addEventListener('click', closeSidebarFn);
  sidebarBackdrop.addEventListener('click', closeSidebarFn);

  loadHero();
  load();
})();
