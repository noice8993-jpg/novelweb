(() => {
  const q = new URLSearchParams(location.search);
  const novelSlug = q.get('novel');
  const chapSlug = q.get('chapter');
  const contentEl = document.getElementById('chapterContent');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const tocLink = document.getElementById('tocLink');
  const rNovel = document.getElementById('rNovelLink');
  const rChapter = document.getElementById('rChapter');
  const backLink = document.getElementById('backLink');
  const progressBar = document.getElementById('readProgress');

  if (!novelSlug || !chapSlug) {
    contentEl.innerHTML = '<div class="error">Parameter tidak lengkap.</div>';
    return;
  }
  backLink.href = `/novel.html?slug=${encodeURIComponent(novelSlug)}`;
  tocLink.href = backLink.href;
  rNovel.href = backLink.href;

  let cur = null;
  let novelCover = '';

  function skeletonChapter() {
    let lines = '';
    for (let i = 0; i < 14; i++) {
      const w = 70 + Math.floor(Math.random() * 30);
      lines += `<div class="skeleton" style="height:18px;margin-bottom:14px;width:${w}%;border-radius:4px"></div>`;
    }
    return lines;
  }

  async function load(chSlug) {
    contentEl.style.opacity = '0.3';
    contentEl.innerHTML = skeletonChapter();
    try {
      cur = await API.chapter(novelSlug, chSlug);
    } catch (e) {
      contentEl.style.opacity = '1';
      contentEl.innerHTML = `<div class="error">${e.message}</div>`;
      return;
    }
    rNovel.textContent = cur.novelTitle || novelSlug;
    rChapter.textContent = cur.title || chSlug;
    document.title = (cur.title || chSlug) + ' — NovelWeb';

    // Reading time estimate (avg 200 wpm)
    const wordCount = (cur.content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(1, Math.round(wordCount / 200));
    const meta = `<div style="text-align:center;color:var(--muted);font-size:13px;font-family:var(--sans);margin-bottom:24px;letter-spacing:.05em">
      ⏱ ${minutes} menit baca · ${wordCount.toLocaleString()} kata
    </div>`;

    contentEl.innerHTML = meta + (cur.content || '<p>(Konten kosong)</p>');
    contentEl.style.opacity = '1';
    prevBtn.disabled = !cur.prev;
    nextBtn.disabled = !cur.next;

    const bm = Store.getBookmarks().find(b => b.slug === novelSlug);
    const histItem = Store.getHistory().find(h => h.slug === novelSlug);
    const cover = (bm && bm.cover) || (histItem && histItem.cover) || novelCover || '';
    novelCover = cover;
    Store.saveProgress(novelSlug, cur.novelTitle || novelSlug, cover, chSlug, cur.title || chSlug);

    const u = new URL(location.href);
    u.searchParams.set('chapter', chSlug);
    history.replaceState(null, '', u);

    window.scrollTo({ top: 0, behavior: 'instant' });
    updateProgress();
  }

  function updateProgress() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    const pct = max > 0 ? (h.scrollTop / max) * 100 : 0;
    progressBar.style.width = pct + '%';
  }
  window.addEventListener('scroll', updateProgress, { passive: true });

  prevBtn.addEventListener('click', () => cur && cur.prev && load(cur.prev));
  nextBtn.addEventListener('click', () => cur && cur.next && load(cur.next));
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === 'ArrowLeft' && cur && cur.prev) load(cur.prev);
    if (e.key === 'ArrowRight' && cur && cur.next) load(cur.next);
  });

  // settings
  const panel = document.getElementById('settingsPanel');
  const backdrop = document.getElementById('panelBackdrop');
  const openP = () => { panel.hidden = false; backdrop.hidden = false; };
  const closeP = () => { panel.hidden = true; backdrop.hidden = true; };
  document.getElementById('settingsBtn').addEventListener('click', openP);
  document.getElementById('closeSettings').addEventListener('click', closeP);
  backdrop.addEventListener('click', closeP);

  const s = Store.getSettings();
  const themeSeg = document.getElementById('themeSeg');
  const fontSel = document.getElementById('fontSel');
  const fsRange = document.getElementById('fontSizeRange');
  const lhRange = document.getElementById('lineHeightRange');
  const fsVal = document.getElementById('fsVal');
  const lhVal = document.getElementById('lhVal');

  function reflectTheme() {
    [...themeSeg.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.v === Store.getSettings().theme));
  }
  // Match font in dropdown
  if ([...fontSel.options].some(o => o.value === s.font)) fontSel.value = s.font;
  fsRange.value = s.fontSize; lhRange.value = s.lineHeight;
  fsVal.textContent = s.fontSize; lhVal.textContent = (+s.lineHeight).toFixed(1);
  reflectTheme();

  themeSeg.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    UI.applyTheme(b.dataset.v);
    reflectTheme();
  });
  function applyReaderVars(s) {
    const r = document.documentElement.style;
    r.setProperty('--reader-font', s.font);
    r.setProperty('--reader-font-size', s.fontSize + 'px');
    r.setProperty('--reader-line-height', s.lineHeight);
  }
  fontSel.addEventListener('change', () => applyReaderVars(Store.setSettings({ font: fontSel.value })));
  fsRange.addEventListener('input', () => { fsVal.textContent = fsRange.value; applyReaderVars(Store.setSettings({ fontSize: +fsRange.value })); });
  lhRange.addEventListener('input', () => { lhVal.textContent = (+lhRange.value).toFixed(1); applyReaderVars(Store.setSettings({ lineHeight: +lhRange.value })); });

  load(chapSlug);
})();
