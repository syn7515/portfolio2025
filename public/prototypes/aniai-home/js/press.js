/* Press articles: the company page's 미디어 cards, the home page's latest news and admin.html share this file.
   Articles live in the artifact's db, collection "press", one document each:
     { url: 'https://…', outlet, title, date: 'YYYY-MM-DD', lang: 'ko' | 'en' | 'both', created, updated }
   The placeholder cards written in company.html stay as the fallback: shown to signed-out visitors (no db),
   while the db is still empty, and on a language that has no articles yet.
   On localhost there is no artifact runtime, so a localStorage stand-in plays the db: open admin.html and
   company.html in two tabs and an article added in one appears in the other. */
(() => {
  const LOCAL = true; /* portfolio copy: always the localStorage stand-in */
  const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const LANGS = ['ko', 'en', 'both'];

  /* ---- localhost stand-in for claude.use('db'): just the calls this file and admin.html make ---- */
  function mockDb() {
    const KEY = 'aniai-dev-db' + ((d => d ? ':' + d : '')(new URLSearchParams(location.search).get('db'))); /* portfolio copy: a card's own store (?db=) */
    const meta = { fromCache: false, hasPendingWrites: false };
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch (e) { return {} } };
    const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch (e) {} };
    const subs = new Set();
    const notify = () => subs.forEach(f => f());
    addEventListener('storage', e => { if (e.key === KEY) notify() });
    const snap = (id, v) => { const d = v && Object.freeze({ ...v }); return { id, exists: !!v, data: () => d, metadata: meta } };
    const list = path => {
      const all = load(), pre = path + '/';
      const docs = Object.keys(all).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => snap(k.slice(pre.length), all[k]));
      return { docs, size: docs.length, empty: !docs.length, metadata: meta, docChanges: () => [] };
    };
    const docRef = path => ({
      id: path.split('/').pop(), path,
      async get() { return snap(this.id, load()[path]) },
      async set(d) { const s = load(); s[path] = JSON.parse(JSON.stringify(d)); save(s); notify() },
      async update(d) { const s = load(); if (!s[path]) throw { code: 'invalid_argument', message: 'no document' }; s[path] = { ...s[path], ...d }; save(s); notify() },
      async delete() { const s = load(); delete s[path]; save(s); notify() }
    });
    const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return {
      local: true,
      doc: docRef,
      collection: path => ({
        path,
        doc: id => docRef(path + '/' + (id || rid())),
        async get() { return list(path) },
        onSnapshot(next) { const f = () => next(list(path)); subs.add(f); setTimeout(f, 60); return () => subs.delete(f) }
      })
    };
  }

  /* ---- runtime ---- */
  // the artifact runtime defines window.claude; give it a moment in case this script runs first
  async function runtime() {
    for (let i = 0; !window.claude && i < 30; i++) await new Promise(r => setTimeout(r, 100));
    return window.claude && typeof window.claude.use === 'function' ? window.claude : null;
  }
  let dbp, userp;
  const openDb = () => dbp || (dbp = (async () => {
    if (LOCAL && !window.claude) return mockDb();
    const c = await runtime(); if (!c) return null;
    try { return await c.use('db') } catch (e) { return null }
  })());
  const openUser = () => userp || (userp = (async () => {
    if (LOCAL && !window.claude) return null;
    const c = await runtime(); if (!c) return null;
    try { return await c.use('user') } catch (e) { return null }
  })());

  /* ---- data ---- */
  const str = v => typeof v === 'string' ? v.trim() : '';
  // every document, cleaned; `ok` says whether it is complete enough to show on the site
  function rows(qs) {
    return qs.docs.map(d => {
      const x = d.data() || {};
      const it = { id: d.id, url: str(x.url), outlet: str(x.outlet), title: str(x.title), date: str(x.date), lang: LANGS.includes(x.lang) ? x.lang : '', created: str(x.created), updated: str(x.updated) };
      it.ok = it.url.startsWith('https://') && !!it.outlet && !!it.title && DATE.test(it.date) && !!it.lang
        // the English page never shows Korean text
        && !(it.lang !== 'ko' && (HANGUL.test(it.title) || HANGUL.test(it.outlet)));
      return it;
    }).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created.localeCompare(a.created));
  }
  const forLang = (items, l) => items.filter(it => it.ok && (it.lang === 'both' || it.lang === l));
  const dateText = d => DATE.test(d) ? d.replace(/-/g, '.') : d;

  /* ---- card (same markup as the placeholders; the headline link stretches over the whole card) ---- */
  const EXT = '<svg class="ext-i" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4"/></svg>';
  const NEWTAB = '<span class="sr" lang="ko"> (새 탭에서 열림)</span><span class="sr" lang="en"> (opens in a new tab)</span>';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e };
  function card(it) {
    const li = el('li', 'pr real');
    // an English headline on the Korean page keeps the English weight (Korean headlines are set heavier)
    const p = el('p', 'pr-t' + (HANGUL.test(it.title || '') ? '' : ' latin'));
    const a = el('a', 'pr-a', it.title || '');
    if (it.url && it.url.startsWith('https://')) { a.href = it.url; a.target = '_blank'; a.rel = 'noopener' }
    a.insertAdjacentHTML('beforeend', NEWTAB);
    p.append(a);
    const d = el('span', 'pr-d');
    const t = el('time', null, dateText(it.date || '')); if (DATE.test(it.date)) t.dateTime = it.date;
    d.append(t); d.insertAdjacentHTML('beforeend', EXT);
    li.append(el('span', 'pr-o', it.outlet || ''), p, d);
    return li;
  }

  /* ---- outlet guess from the link's host (only fills an empty field) ---- */
  const OUTLETS = {
    'hankyung.com': '한국경제', 'mk.co.kr': '매일경제', 'sedaily.com': '서울경제', 'edaily.co.kr': '이데일리', 'mt.co.kr': '머니투데이',
    'chosun.com': '조선일보', 'biz.chosun.com': '조선비즈', 'joongang.co.kr': '중앙일보', 'donga.com': '동아일보', 'hani.co.kr': '한겨레',
    'khan.co.kr': '경향신문', 'yna.co.kr': '연합뉴스', 'news1.kr': '뉴스1', 'newsis.com': '뉴시스', 'etnews.com': '전자신문',
    'zdnet.co.kr': '지디넷코리아', 'bloter.net': '블로터', 'thebell.co.kr': '더벨', 'venturesquare.net': '벤처스퀘어', 'platum.kr': '플래텀',
    'asiae.co.kr': '아시아경제', 'fnnews.com': '파이낸셜뉴스', 'heraldcorp.com': '헤럴드경제', 'sbs.co.kr': 'SBS', 'kbs.co.kr': 'KBS', 'imbc.com': 'MBC',
    'koreaherald.com': 'The Korea Herald', 'koreatimes.co.kr': 'The Korea Times', 'koreajoongangdaily.joins.com': 'Korea JoongAng Daily',
    'techcrunch.com': 'TechCrunch', 'theverge.com': 'The Verge', 'wired.com': 'Wired', 'forbes.com': 'Forbes', 'bloomberg.com': 'Bloomberg',
    'reuters.com': 'Reuters', 'cnbc.com': 'CNBC', 'businessinsider.com': 'Business Insider', 'fastcompany.com': 'Fast Company',
    'venturebeat.com': 'VentureBeat', 'nytimes.com': 'The New York Times', 'wsj.com': 'The Wall Street Journal',
    'nrn.com': 'Nation’s Restaurant News', 'qsrmagazine.com': 'QSR Magazine', 'fsrmagazine.com': 'FSR Magazine',
    'restaurantbusinessonline.com': 'Restaurant Business', 'restaurantdive.com': 'Restaurant Dive', 'pymnts.com': 'PYMNTS',
    'therobotreport.com': 'The Robot Report', 'eater.com': 'Eater'
  };
  function guessOutlet(url) {
    let h; try { h = new URL(url).hostname.replace(/^(www|m|news|n)\./, '') } catch (e) { return '' }
    for (let k = h; k.includes('.'); k = k.slice(k.indexOf('.') + 1)) if (OUTLETS[k]) return OUTLETS[k];
    return '';
  }

  window.AniaiPress = { LOCAL, HANGUL, DATE, openDb, openUser, rows, forLang, card, dateText, guessOutlet };

  /* ---- home page (2026-12-29): the latest three as rows. Until there is an article in the language on screen, the placeholder rows written in
     index.html stay up everywhere, like the company page's cards (user's call, 2026-12-29) ---- */
  function row(it) {
    const li = el('li'), t = el('p', 'nw-t' + (HANGUL.test(it.title) ? '' : ' latin')), a = el('a', null, it.title);
    a.href = it.url; a.target = '_blank'; a.rel = 'noopener'; a.insertAdjacentHTML('beforeend', NEWTAB); t.append(a);
    const m = el('p', 'nw-m'), d = el('time', 'nw-d', dateText(it.date)); d.dateTime = it.date;
    m.append(el('span', null, it.outlet), d); li.append(t, m);
    return li;
  }
  const news = document.querySelector('.news');
  if (news) {
    const ul = news.querySelector('ul'), stand = [...ul.children];
    let all = [], was = null;
    const draw = () => {
      const l = document.documentElement.dataset.lang === 'en' ? 'en' : 'ko', top = forLang(all, l).slice(0, 3), key = l + JSON.stringify(top);
      if (key === was) return;
      was = key;
      ul.replaceChildren(...(top.length ? top.map(row) : stand));
      dispatchEvent(new Event('scroll')); // its scroll fade is worked out in index.html
    };
    draw();
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    openDb().then(db => { if (db) db.collection('press').onSnapshot(qs => { all = rows(qs); draw() }, () => {}) });
  }

  /* ---- company page: 3 cards, "더 보기" reveals 3 more at a time ---- */
  const list = document.getElementById('pr-list');
  const box = document.querySelector('.pr-more');
  if (!list) return;
  const STEP = 3;
  const btn = box && box.querySelector('button');
  const placeholders = [...list.children].map(li => li.cloneNode(true));
  const rest = () => list.querySelectorAll('.pr[hidden]');
  function paginate() {
    [...list.children].forEach((li, i) => { li.hidden = i >= STEP });
    if (box) box.hidden = !rest().length;
  }
  if (btn) btn.addEventListener('click', () => {
    const batch = [...rest()].slice(0, STEP);
    batch.forEach((li, i) => { li.hidden = false; li.style.setProperty('--i', i); li.classList.add('in') });
    // once the button is gone, keep keyboard focus at the first card that just appeared
    if (!rest().length) { box.hidden = true; batch[0].tabIndex = -1; batch[0].focus({ preventScroll: true }) }
  });
  paginate();

  const lang = () => document.documentElement.dataset.lang === 'en' ? 'en' : 'ko';
  let items = [], shown = lang() + '|';
  function render() {
    const mine = forLang(items, lang());
    const key = lang() + '|' + mine.map(it => [it.id, it.url, it.outlet, it.title, it.date].join('\u0001')).join('\u0002');
    if (key === shown) return;
    shown = key;
    list.replaceChildren(...(mine.length ? mine.map(card) : placeholders.map(li => li.cloneNode(true))));
    paginate();
  }
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
  openDb().then(db => {
    if (!db) return;
    db.collection('press').onSnapshot(qs => { items = rows(qs); render() }, () => {});
  });
})();
