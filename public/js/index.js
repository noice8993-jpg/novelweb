(() => {
  const PAGE_SIZE = 20;
  const state = { type: '', q: null, offset: 0, page: 1, hasNext: false, mode: null };
  const grid = document.getElementById('grid');
  const tabs = document.getElementById('typeTabs');
  const title = document.getElementById('listTitle');
  const sub = document.getElementById('listSub');
  const pageInfo = document.getElementById('pageInfo');
  const prevBtn = document.getElementById('prevPage');
  const nextBtn = document.getElementById('nextPage');

  async function load() {
    grid.innerHTML = UI.skeletonGrid(12);
    [...tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('active', (b.dataset.type || '') === (state.type || '')));
    title.textContent = '🔞 Doujindesu';
    sub.textContent = state.mode === 'search' ? `Hasil: "${state.q}" · 18+` : 'Konten dewasa · 18+';
    try {
      const data = await API.adultList(state.offset, { type: state.type, search: state.mode === 'search' ? state.q : '' });
      state.hasNext = data.hasNext;
      if (!data.items.length) grid.innerHTML = '<div class="loading">Tidak ada hasil ditemukan.</div>';
      else grid.innerHTML = data.items.map(UI.adultCard).join('');
    } catch (e) {
      grid.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
      return;
    }
    pageInfo.textContent = `Halaman ${state.page}`;
    prevBtn.disabled = state.offset <= 0;
    nextBtn.disabled = !state.hasNext;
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

  document.getElementById('searchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('searchInput').value.trim();
    if (!q) return;
    state.mode = 'search'; state.q = q; state.offset = 0; state.page = 1;
    load();
  });

  load();
})();
