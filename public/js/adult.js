(() => {
  const PAGE_SIZE = 20;
  const state = { offset: 0, type: '', q: null, page: 1, hasNext: false };
  const grid = document.getElementById('grid');
  const tabs = document.getElementById('typeTabs');
  const titleEl = document.getElementById('listTitle');
  const subEl = document.getElementById('listSub');
  const pageInfo = document.getElementById('pageInfo');
  const prevBtn = document.getElementById('prevPage');
  const nextBtn = document.getElementById('nextPage');

  // ── Age gate ───────────────────────────────
  const gate = document.getElementById('ageGate');
  const mainContent = document.getElementById('mainContent');
  const admitted = localStorage.getItem('nv:adult18') === 'yes';
  if (admitted) { gate.classList.add('hidden'); mainContent.hidden = false; load(); }
  else { gate.classList.remove('hidden'); }
  document.getElementById('gateYes').addEventListener('click', () => {
    localStorage.setItem('nv:adult18', 'yes');
    gate.classList.add('hidden');
    mainContent.hidden = false;
    load();
  });

  function proxyCover(url) {
    if (!url || !url.startsWith('https://pic.desu.xxx/')) return url;
    return '/api/18plus-img?u=' + encodeURIComponent(url);
  }
  function card(m) {
    const cover = proxyCover(m.cover);
    const link = `/adultread.html?slug=${encodeURIComponent(m.slug)}`;
    const sub = `${m.type || '?'}` + (m.rating ? ` · ⭐ ${m.rating}` : '');
    return `<div class="card card-adult">
      <a href="${link}">
        <div class="cover-wrap" ${cover ? `style="--cover-bg:url('${cover.replace(/"/g, '&quot;')}')"` : ''}>
          <img class="cover" loading="lazy" src="${cover || ''}" alt="${escapeHtml(m.title)}"
            onerror="this.classList.add('broken')">
        </div>
        <div class="cardbody">
          <div class="ttl">${escapeHtml(m.title)}</div>
          <div class="sub">${escapeHtml(sub)}<span class="badge18 badge18-sm">18+</span></div>
        </div>
      </a>
    </div>`;
  }

  async function load() {
    grid.innerHTML = UI.skeletonGrid(12);
    [...tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('active', (b.dataset.type || '') === (state.type || '')));
    if (state.mode === 'search') { titleEl.textContent = 'Hasil pencarian'; subEl.textContent = `"${state.q}"`; }
    else { titleEl.textContent = '18+ Doujinshi & Manga'; subEl.textContent = state.type ? state.type : ''; }
    try {
      const data = await API.adultList(state.offset, { type: state.type, search: state.mode === 'search' ? state.q : '' });
      state.hasNext = data.hasNext;
      if (!data.items.length) grid.innerHTML = '<div class="loading">Tidak ada hasil.</div>';
      else grid.innerHTML = data.items.map(card).join('');
      pageInfo.textContent = `Halaman ${state.page}`;
      prevBtn.disabled = state.offset <= 0;
      nextBtn.disabled = !data.hasNext;
    } catch (e) {
      grid.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
    }
  }

  tabs.addEventListener('click', e => {
    const btn = e.target.closest('button[data-type]');
    if (!btn) return;
    const t = btn.dataset.type || '';
    if (t === state.type) return;
    state.type = t; state.offset = 0; state.page = 1; state.mode = null;
    load();
  });
  prevBtn.addEventListener('click', () => { if (state.offset > 0) { state.offset -= PAGE_SIZE; state.page--; load(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  nextBtn.addEventListener('click', () => { state.offset += PAGE_SIZE; state.page++; load(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

  document.getElementById('adultSearchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('adultSearchInput').value.trim();
    if (!q) return;
    state.mode = 'search'; state.q = q; state.offset = 0; state.page = 1;
    load();
  });
})();
