{
  const root = document.documentElement;
  const setLang = (l, save = true) => {
    /* mobile menu open: the panel changes height with the language (Careers is Korean-only), so ease it instead of snapping */
    const mn = document.getElementById('menu'), nv = document.querySelector('.nav');
    const live = save && mn && nv && nv.classList.contains('open') && root.dataset.lang !== l && mn.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches;
    const h0 = live ? mn.getBoundingClientRect().height : 0, ml = live && mn.querySelector('.menu-lang'), y0 = ml ? ml.getBoundingClientRect().top : 0;
    const was = live ? [...mn.children].filter(c => c.offsetParent) : [];
    root.dataset.lang = l; root.lang = l;
    if (live) {
      const h1 = mn.getBoundingClientRect().height, o = { duration: 300, easing: 'cubic-bezier(.23,1,.32,1)' };
      if (Math.abs(h1 - h0) > 1) {
        mn.style.overflow = 'hidden';
        mn.animate({ height: [h0 + 'px', h1 + 'px'] }, o).finished.then(() => { mn.style.overflow = '' }, () => { mn.style.overflow = '' });
        if (ml) ml.animate({ transform: ['translateY(' + (y0 - ml.getBoundingClientRect().top) + 'px)', 'none'] }, o);
        [...mn.children].forEach(c => { if (c.offsetParent && !was.includes(c)) c.animate({ opacity: [0, 1] }, { duration: 260, delay: 60, easing: 'ease', fill: 'backwards' }) });
      }
    }
    document.querySelectorAll('[data-ko][data-en]').forEach(el => el.setAttribute('aria-label', el.dataset[l]));
    document.getElementById('lang-label').textContent = l === 'ko' ? 'KO' : 'EN';
    document.querySelectorAll('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setLang === l));
    const t = document.querySelector('title[data-ko]'); if (t) document.title = t.dataset[l];
    if (save) try { localStorage.setItem('aniai-lang', l) } catch (e) {}
  };
  const nav = document.querySelector('.nav'), burger = document.getElementById('burger');
  const scrim = document.getElementById('scrim');
  const setMenu = o => { nav.classList.toggle('open', o); scrim.classList.toggle('on', o); document.body.classList.toggle('locked', o); burger.setAttribute('aria-expanded', o) };
  scrim.addEventListener('click', () => setMenu(false));
  matchMedia('(min-width: 821px)').addEventListener('change', e => {
    if (e.matches) setMenu(false);
    // crossing the breakpoint must not play the mobile menu's exit fade
    nav.classList.add('rs'); requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove('rs')));
  });
  const pHero = document.querySelector('.p-hero');
  const onScroll = () => {
    nav.classList.toggle('stuck', scrollY > 24);
    if (pHero) nav.classList.toggle('over', pHero.getBoundingClientRect().bottom > (nav.offsetTop + nav.offsetHeight));
    root.classList.toggle('end', scrollY > (document.documentElement.scrollHeight - innerHeight) / 2);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  burger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  document.querySelectorAll('#menu a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false) });
  document.getElementById('lang').addEventListener('click', () => setLang(root.dataset.lang === 'ko' ? 'en' : 'ko'));
  // narrow screens: the language choice lives inside the menu (KO / EN buttons); the menu stays open so the change is seen
  document.querySelectorAll('[data-set-lang]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.setLang === (root.dataset.lang || 'ko')); b.addEventListener('click', () => setLang(b.dataset.setLang)); });
  // first visit (nothing chosen yet): the head script picked the language from the browser's preferred languages (ko → Korean, anything else → English);
  // apply it to labels/title without saving, so only an explicit KO/EN choice is remembered
  { let s = null; try { s = localStorage.getItem('aniai-lang') } catch (e) {} setLang(s === 'ko' || s === 'en' ? s : (root.dataset.lang === 'ko' ? 'ko' : 'en'), false); }
}
/* theme switch (footer): light / dark / system. Stored in localStorage 'aniai-theme'; html[data-scheme] overrides system + viewer theme. */
{
  const root = document.documentElement, box = document.querySelector('.theme');
  const LIGHT_ONLY = true; // 2026-12-14: dark mode is off site-wide. The dark styles stay in the css; set this to false (and drop the .theme rule at the end of site.css and the head scripts' forced 'light') to bring it back.
  const apply = t => {
    if (LIGHT_ONLY) { if (!root.dataset.tone) root.dataset.scheme = 'light'; /* data-tone: the dark red trial (index.html?red) keeps its own scheme */ return }
    if (t === 'light' || t === 'dark') root.dataset.scheme = t; else { delete root.dataset.scheme; t = 'system' }
    if (box) box.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.t === t));
  };
  let cur = 'system'; try { cur = localStorage.getItem('aniai-theme') || 'system' } catch (e) {}
  apply(cur);
  if (box) {
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      apply(b.dataset.t); try { localStorage.setItem('aniai-theme', b.dataset.t) } catch (e) {}
    });
    box.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const bs = [...box.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      if (i < 0) return; e.preventDefault();
      const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); n.click();
    });
  }
}
/* products carousel: native scroll-snap; mouse drag, buttons and arrow keys on top */
document.querySelectorAll('.points').forEach(sec => {
  const car = sec.querySelector('.car'), [prev, next] = sec.querySelectorAll('.car-btn');
  const cards = [...car.children];
  const step = () => cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : car.clientWidth;
  // (2026-12-16) when every card fits in the window there is nothing to scroll: no buttons, the cards centred on the viewport,
  // and the title starts over the first card (--fit-x = the left edge of the centred cards, from the strip's left)
  let fitW = 0;
  const fit = () => {
    // (2026-12-29) measured in the fitting layout, at the row's widest (each card in turn once), transitions off:
    // the sliding layout has larger cards, so measuring in that one kept the row from ever fitting again
    const cw = car.clientWidth, moved = cw !== fitW; fitW = cw;
    document.documentElement.style.setProperty('--cw', cw + 'px');
    document.documentElement.style.setProperty('--kr', (.64 + .21 * Math.max(0, Math.min(1, (cw - 1150) / 350))).toFixed(3)); // resting cards: smaller while the row is tight
    const was = sec.classList.contains('fits'), on = cards.map(c => c.classList.contains('on'));
    cards.forEach(c => { c.style.transition = 'none' });
    sec.classList.add('fits');
    const cs = getComputedStyle(car), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    let span = 0;
    cards.forEach((c, k) => {
      cards.forEach((d, j) => d.classList.toggle('on', j === k));
      span = Math.max(span, cards[cards.length - 1].getBoundingClientRect().right - cards[0].getBoundingClientRect().left);
    });
    cards.forEach((c, k) => c.classList.toggle('on', on[k]));
    const fits = span + pad <= car.clientWidth + 1;
    sec.classList.toggle('fits', fits);
    car.offsetWidth;
    cards.forEach(c => { c.style.transition = '' });
    if ((fits !== was || moved) && window.__carLay) window.__carLay();
    if (fits) { car.scrollLeft = 0; sec.style.setProperty('--fit-x', ((car.clientWidth - span) / 2) + 'px'); }
  };
  const update = () => {
    prev.disabled = car.scrollLeft <= 2;
    next.disabled = car.scrollLeft >= car.scrollWidth - car.clientWidth - 2;
  };
  const go = d => car.scrollBy({ left: d * step() });
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  car.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1) }
  });
  car.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { fit(); update(); });
  let sx = 0, sl = 0, down = false, moved = false;
  car.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false; sx = e.clientX; sl = car.scrollLeft;
    car.setPointerCapture(e.pointerId); car.classList.add('drag');
  });
  car.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - sx; if (Math.abs(dx) > 3) moved = true;
    car.scrollLeft = sl - dx;
  });
  const end = () => {
    if (!down) return; down = false;
    const i = Math.max(0, Math.min(cards.length - 1, Math.round(car.scrollLeft / step())));
    car.classList.remove('drag');
    car.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft });
  };
  car.addEventListener('pointerup', end); car.addEventListener('pointercancel', end);
  car.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false } }, true);
  fit(); update(); document.fonts?.ready.then(() => { fit(); update(); });
});
/* dev bar (draft only, hidden): open the page with #dev to show it. Gray families for comparison, stored in localStorage 'aniai-dev'. Default = zinc. */
if (location.hash === '#dev') {
  const root = document.documentElement;
  let st = {}; try { st = JSON.parse(localStorage.getItem('aniai-dev') || '{}') } catch (e) {}
  const save = () => { try { localStorage.setItem('aniai-dev', JSON.stringify(st)) } catch (e) {} };
  const grays = {
    zinc:    ['#f4f4f5', '#a1a1aa', '#52525b', '#18181b'],
    slate:   ['#f1f5f9', '#94a3b8', '#475569', '#0f172a'],
    gray:    ['#f3f4f6', '#9ca3af', '#4b5563', '#111827'],
    neutral: ['#f5f5f5', '#a3a3a3', '#525252', '#171717'],
    stone:   ['#f5f5f4', '#a8a29e', '#57534e', '#1c1917'],
    aniai:   ['#F4F2F0', '#B5B0AC', '#736E6A', '#292623']
  };
  const name = k => k === 'aniai' ? 'Warm' : k[0].toUpperCase() + k.slice(1);
  const bar = document.createElement('div');
  bar.className = 'devbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Dev bar');
  bar.innerHTML =
    '<b>Gray</b><div class="grp">' + Object.entries(grays).map(([k, c]) =>
      `<button type="button" data-v="${k}" title="${k === 'zinc' ? 'Tailwind zinc (current)' : k === 'aniai' ? 'Earlier warm gray' : 'Tailwind ' + k}"><span class="sw">${c.map(x => `<i style="background:${x}"></i>`).join('')}</span>${name(k)}</button>`).join('') + '</div>' +
    '<button type="button" class="x" aria-label="Collapse dev bar">–</button>';
  const apply = () => {
    const g = grays[st.gray] ? st.gray : 'zinc';
    if (g === 'zinc') delete root.dataset.gray; else root.dataset.gray = g;
    bar.querySelectorAll('.grp button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === g));
    bar.classList.toggle('min', !!st.min);
    const x = bar.querySelector('.x'); x.textContent = st.min ? 'Dev' : '–'; x.setAttribute('aria-label', st.min ? 'Open dev bar' : 'Collapse dev bar');
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('x')) st.min = !st.min; else st.gray = b.dataset.v;
    save(); apply();
  });
  document.body.appendChild(bar); apply();
}
/* 도입 문의 dialog (product hero). Native <dialog>: Esc closes, backdrop click closes, page scroll locked while open.
   Sending: when the page provides window.__inquiry (the Squarespace build: tools/squarespace/inquiry.js) submit really sends, and the thank-you view waits for
   it to be confirmed. Without it (this draft, the artifact) nothing is sent and submit only shows the thank-you state. */
// one binding per dialog; focus goes back to whichever button opened it, without scrolling the page
document.querySelectorAll('dialog.dlg').forEach(dlg => {
  if (!dlg.showModal) return;
  const form = dlg.querySelector('form'), done = dlg.querySelector('.done'), err = dlg.querySelector('.err');
  let opener = null;
  const pv = dlg.querySelector('.pv');
  const reset = () => { form.reset(); form.hidden = false; done.hidden = true; done.classList.remove('in'); if (pv) pv.hidden = true; err.hidden = true; form.classList.remove('tried') };
  document.querySelectorAll(`[data-open="${dlg.id}"]`).forEach(btn => btn.addEventListener('click', () => {
    opener = btn; reset(); syncLang(); dlg.classList.toggle('at-nav', !!btn.closest('.nav') && innerWidth < 1600); /* (2026-12-17) on large screens (1600px+) the corner is far from where you look: centred like the hero's */ /* opened from the header button: the card sits under it, top right */ dlg.showModal(); document.body.classList.add('locked');
    // straight to typing: focus the first field of the form for the current language (the other fieldset is disabled)
    const first = dlg.querySelector('form fieldset:not(:disabled) :is(input:not([type=hidden],[type=checkbox],[type=radio]),textarea,select)'); if (first) first.focus({ preventScroll: true });
  }));
  dlg.addEventListener('close', () => {
    document.body.classList.remove('locked');
    if (opener && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
    opener = null;
  });
  // exit animates too (faster than enter): .closing plays, then the real close()
  const shut = () => {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    dlg.classList.add('closing');
    /* (2026-12-16 "안 눌러도 닫힘") the end-of-animation listener used to stay attached whenever the closing animation did not run (the top-right card's
       entry animation outranked it, so only the 400ms timeout closed it) - and the next time the dialog opened, its entry animation (or any animation
       inside it) ending closed it on its own. Now: only the dialog's own animation counts, and the listener and timer are always cleared together */
    let tm = 0;
    const end = e => { if (e.target === dlg) fin() };
    const fin = () => { clearTimeout(tm); dlg.removeEventListener('animationend', end); if (!dlg.classList.contains('closing')) return; dlg.classList.remove('closing'); dlg.close() };
    dlg.addEventListener('animationend', end); tm = setTimeout(fin, 400);
  };
  dlg.addEventListener('cancel', e => { e.preventDefault(); if (pv && !pv.hidden) pvBack(); else shut() });
  dlg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', shut));
  /* backdrop close (2026-12-16 fix, "모달이 가끔 알아서 닫힘"): a click whose target is the dialog element is not always a backdrop click - pressing inside a
     field, dragging to select text and letting go outside the card (or over the scrollbar) also lands on the dialog, and closed it. Now both the press and the release
     have to be outside the card's box */
  const outside = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom };
  let downOut = false;
  dlg.addEventListener('pointerdown', e => { downOut = e.target === dlg && outside(e) });
  dlg.addEventListener('click', e => { const ok = downOut && e.target === dlg && outside(e); downOut = false; if (ok) shut() });
  /* privacy view (KO 개인정보 수집 및 이용 동의): opens inside the same dialog instead of leaving the page.
     Forward slides in from the right, back from the left (faster); the dialog's height eases between the two. */
  let pvTop = 0, pvBtn = null;
  const pvSwap = (from, to, dir, top) => {
    const h0 = dlg.offsetHeight;
    from.hidden = true; to.hidden = false; dlg.scrollTop = top;
    if (!to.animate) return;
    if (calm.matches) { to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease' }); return }
    const h1 = dlg.offsetHeight, ms = dir > 0 ? 280 : 220, ease = 'cubic-bezier(.23,1,.32,1)';
    if (Math.abs(h1 - h0) > 1) { dlg.style.overflow = 'hidden'; dlg.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: ms, easing: ease }).finished.finally(() => { dlg.style.overflow = '' }) }
    to.animate([{ opacity: 0, transform: `translateX(${dir * 16}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, easing: ease });
  };
  const pvOpen = btn => { pvBtn = btn; pvTop = dlg.scrollTop; pvSwap(form, pv, 1, 0); pv.focus({ preventScroll: true }) };
  const pvBack = () => { pvSwap(pv, form, -1, pvTop); if (pvBtn) pvBtn.focus({ preventScroll: true }) };
  if (pv) {
    form.querySelectorAll('[data-pv]').forEach(b => b.addEventListener('click', () => pvOpen(b)));
    pv.querySelector('[data-pv-back]').addEventListener('click', pvBack);
    pv.querySelector('[data-pv-agree]').addEventListener('click', () => { const c = form.querySelector('fieldset:not([disabled]) [name=agree]'); if (c) c.checked = true; pvBack() });
  }
  // only the visible language's fields take part (disabled controls skip validation and aren't sent)
  const syncLang = () => form.querySelectorAll('fieldset[data-lang]').forEach(fs => fs.disabled = fs.dataset.lang !== (document.documentElement.dataset.lang || 'ko'));
  // Submit shows a short sending state, then the dialog eases from the form's height to the thank-you card's.
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), errText = [...err.childNodes];
  form.addEventListener('submit', e => {
    e.preventDefault(); syncLang(); form.classList.add('tried');
    err.replaceChildren(...errText);
    if (!form.checkValidity()) { err.hidden = false; form.querySelector(':invalid').focus(); return }
    err.hidden = true;
    const btn = form.querySelector('[type=submit]');
    if (btn.classList.contains('busy')) return;
    btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true');
    const fs = form.querySelector('fieldset:not([disabled])'), em = fs.querySelector('[name=email]').value.trim(), mail = em || fs.querySelector('[name=phone]').value.trim();
    const Q = window.__inquiry;
    const stop = x => {
      btn.classList.remove('busy'); btn.removeAttribute('aria-busy');
      err.textContent = Q.text(x, fs.dataset.lang); err.hidden = false; err.scrollIntoView({ block: 'nearest' });
    };
    Promise.all([Q && Q.send(fs), new Promise(ok => setTimeout(ok, 700))]).then(() => {
      const box = dlg.querySelector('.dlg-in'), h0 = box.offsetHeight, w0 = dlg.offsetWidth;
      dlg.querySelectorAll('.done-mail').forEach(b => { b.textContent = ''; mail.split(/(?=@)/).forEach((part, k) => { if (k) b.append(document.createElement('wbr')); b.append(part) }) }); /* a long address breaks before the @, not mid-word */ dlg.querySelectorAll('.done-u').forEach(u => u.textContent = em ? '주소로' : '번호로');
      form.hidden = true; done.hidden = false; dlg.scrollTop = 0;
      btn.classList.remove('busy'); btn.removeAttribute('aria-busy');
      done.focus({ preventScroll: true }); printTicket(dlg.querySelector('.done-art'), fs, dlg);
      if (calm.matches || !box.animate) { done.classList.add('in'); return }
      // the card's height at the width the dialog is widening to (its .36s width transition), not at the form's: measured
      // at the form's, it came out taller and snapped down when the height animation ended
      dlg.style.transition = 'none'; const h1 = box.offsetHeight;
      dlg.style.width = w0 + 'px'; void dlg.offsetWidth; dlg.style.transition = ''; dlg.style.width = '';
      box.style.overflow = 'hidden';
      box.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 360, easing: 'cubic-bezier(.23,1,.32,1)' })
        .finished.finally(() => { box.style.overflow = '' });
      done.classList.add('in');
    }, stop);
  });
});
/* done view artwork (2026-12-17, 8번 "주문서 출력"): a kitchen ticket printer in glyphs. The ticket - with what was just sent printed on it - feeds
   out of the slot line by line, then hangs and sways a little in 3D (a plane turning about its vertical axis, its foot curling towards you), drawn
   cell by cell like the home hero: paper is a faint glyph texture, print is ink. Latin only on the ticket (a Korean glyph is two cells wide), so a
   Korean name is left off. Runs only while the done view is open; reduced motion gets the printed ticket, still */
function printTicket(pre, fs, dlg) {
  if (!pre) return;
  const C = 32, PW = 26, TW = 20, TO = 3, cx = (C - 1) / 2, ramp = ' .:-=+ox%#@', calmM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const val = n => (fs && fs.querySelector(`[name=${n}]`) || {}).value || '';
  const latin = t => /^[\x20-\x7e]+$/.test(t) ? t.trim().toUpperCase() : '';
  const pad2 = n => String(n).padStart(2, '0'), now = new Date(), no = String(1000 + Math.floor(Math.random() * 9000));
  const tel = latin(val('phone').replace(/[^\d+\- ]/g, '')), who = latin([val('first_name'), val('last_name')].join(' ').trim() || val('name')), org = latin(val('company'));
  const fit = t => t.length > TW ? t.slice(0, TW - 1) + '.' : t;
  const row = (a, b = '') => { const w = TW; return (a + ' '.repeat(Math.max(1, w - a.length - b.length)) + b).slice(0, w) };
  const dash = '-'.repeat(TW), item = (n, t) => row(n + ' ' + t, ''), meta = (k, v) => v ? [row(k, fit(v).slice(0, TW - k.length - 1))] : [];
  /* (2026-12-17 "영수증 좀 더 길게") a full kitchen order ticket: header, order line, guest, the "items" (what happens next), status, sign-off */
  const lines = ['ANIAI TEST KITCHEN', 'NEW YORK / SEOUL', dash,
    row('DEMO REQUEST', '#' + no), row(`${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}/${String(now.getFullYear()).slice(2)}`, `${pad2(now.getHours())}:${pad2(now.getMinutes())}`), dash]
    .concat(meta('GUEST', who), meta('CO', org), meta('TEL', tel), (who || org || tel) ? [dash] : [],
      [item('1x', 'ALPHA GRILL DEMO'), item('1x', 'RECIPE SETUP'), item('1x', 'KITCHEN VISIT'), dash,
       row('STATUS', 'RECEIVED'), row('NEXT', 'WE WILL CALL'), dash, '      THANK YOU', '   * * * * * * *', '']);
  /* (2026-12-17 "조금 복잡해 보여, 중요 정보만 하이라이트") the request number, who sent it and the status are printed in full ink; everything else is a quiet print */
  const keys = ['#' + no, who && fit(who), org && fit(org), tel && fit(tel), 'RECEIVED'].filter(Boolean);
  const hot = lines.map(t => { const m = new Array(t.length).fill(0); keys.forEach(k => { let p = t.indexOf(k); while (p >= 0) { for (let q = 0; q < k.length; q++) m[p + q] = 1; p = t.indexOf(k, p + k.length) } }); return m });
  const TL = lines.length + 1; // + the torn foot
  const top = 3, ROWS = top - 1 + TL, maxL = TL; // as tall as this ticket: no empty rows under a short one
  const esc = c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c;
  // the printer: a lit top, a front with the slot, a lip the paper slides over
  const machine = r => { let s = ''; for (let c = 0; c < C; c++) { const d = Math.abs(c - cx), e = d > 14.5;
      if (e) { s += ' '; continue }
      const edge = d > 13.5, slot = d <= PW / 2 + .5;
      s += r === 0 ? (edge ? '.' : ':') : r === 1 ? (edge ? '|' : slot ? '=' : '+') : (edge ? (c < cx ? '\\' : '/') : '-') }
    return s };
  const M = [machine(0), machine(1), machine(2)];
  /* the paper hangs from the slot: each row slides sideways as a whole (a pendulum, more towards the foot) and narrows/shades with the twist, so
     the printed characters never get resampled - they move by whole cells and stay legible */
  const frame = (L, th, swing, curl) => {
    let html = '';
    for (let r = 0; r < ROWS; r++) {
      const y = r - top + 1, on = y >= 0 && y < L, k = y / Math.max(1, maxL - 1);
      const tw = th * k, ctr = cx + swing * Math.pow(Math.max(0, k), 1.5), rc = Math.round(ctr), half = (PW / 2) * Math.cos(tw) - curl * k * .8;
      for (let c = 0; c < C; c++) {
        let out = null;
        if (on) {
          const x = (c - ctr) / half;
          if (Math.abs(c - ctr) <= half + .5) {
            const u = c - rc + (PW - 1) / 2 | 0, line = L - 1 - y, edge = Math.abs(c - ctr) > half - .5;
            const bright = .55 + .3 * Math.cos(tw) - .3 * x * Math.sin(tw) - .3 * curl * k;
            if (line === 0) out = '<i class="m">' + ((u & 1) ? '^' : 'v') + '</i>';
            else {
              const li = lines.length - line, tx = line <= lines.length ? lines[li] : '', ch = u >= TO && u < TO + TW ? tx[u - TO] : '';
              if (ch && ch !== ' ') out /* print wins over the edge shading */ = (hot[li] && hot[li][u - TO] ? '<b class="h">' : ch === '-' ? '<b class="r">' : '<b>') + esc(ch) + '</b>';
              else if (edge) out = '<i>:</i>';
              else out = bright < .62 ? '<i>' + ramp[Math.max(1, Math.min(2, Math.round((1 - bright) * 3)))] + '</i>' : ' '; /* paper: blank where lit, a faint dot only where the twist shades it */
            }
          }
        }
        if (!out) { const m = r < 3 ? M[r][c] : ' '; out = m === ' ' ? ' ' : '<i class="m">' + esc(m) + '</i>' }
        html += out;
      }
      if (r < ROWS - 1) html += '\n';
    }
    pre.innerHTML = html;
  };
  const tok = (pre._tok = (pre._tok || 0) + 1);
  if (calmM) { frame(maxL, -.15, 0, .3); return }
  const t0 = performance.now() + 220, FEED = 1700;
  const live = () => pre._tok === tok && dlg.open && !pre.closest('.done').hidden;
  const tick = () => {
    if (!live()) return;
    const t = performance.now() - t0;
    if (t < 0) { frame(0, 0, 0, 0); return requestAnimationFrame(tick) }
    const q = Math.min(1, t / FEED), steps = q * maxL, L = Math.floor(steps) + (steps % 1 > .55 ? 1 : 0); // line by line, with the printer's stutter
    const ease = Math.min(1, Math.max(0, (t - FEED) / 1400)), sway = ease * ease * (3 - 2 * ease);
    const s1 = (t - FEED) / 1000, th = sway * .45 * Math.sin(s1 / 1.6 + .5), sw = sway * 1.4 * Math.sin(s1 / 2.1), curl = .15 + .45 * sway * (.5 + .5 * Math.sin(s1 / 2.7 + 1));
    frame(Math.min(maxL, L), th, sw, curl);
    requestAnimationFrame(tick);
  };
  frame(0, 0, 0, 0); requestAnimationFrame(tick);
}
/* nav CTA (도입 문의). Product page: slides in once the hero button has passed under the nav.
   Other pages carry a hidden copy so that, arriving from the product page with it showing, it collapses away smoothly instead of popping off. */
{
  const nav = document.querySelector('.nav'), cta = document.querySelector('.nav-cta'), heroBtn = document.querySelector('.p-copy .btn');
  const KEY = 'aniai-cta';
  const menu = document.getElementById('menu'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  // FLIP the menu across the instant slot change: measure, change layout, then glide it from the old spot (transform only)
  const flip = (change) => {
    const live = !calm.matches && menu && menu.offsetParent && matchMedia('(min-width: 821px)').matches;
    const x0 = live ? menu.getBoundingClientRect().left : 0;
    change();
    if (!live) return;
    const dx = x0 - menu.getBoundingClientRect().left;
    if (Math.abs(dx) > .5) menu.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.23,1,.32,1)' });
  };
  let leaving = 0;
  const show = () => { clearTimeout(leaving); leaving = 0; cta.inert = false; flip(() => { nav.classList.remove('cta-out', 'cta-still'); nav.classList.add('cta-on') }) };
  const hide = () => {
    if (!nav.classList.contains('cta-on') || leaving) return;
    cta.inert = true; nav.classList.remove('cta-still'); nav.classList.add('cta-out');
    // the button fades out in place first, then the slot closes and the menu glides back
    leaving = setTimeout(() => { leaving = 0; flip(() => nav.classList.remove('cta-on', 'cta-out')) }, calm.matches ? 0 : 160);
  };
  const isOn = () => nav.classList.contains('cta-on') && !nav.classList.contains('cta-out');
  if (nav && cta && heroBtn) {
    // (2026-12-19) 820px and under: the header button is hidden (CSS) and a floating bar at the bottom carries the CTA; it steps aside for the footer
    const bar = document.getElementById('cta-bar'), foot = document.querySelector('footer');
    const upd = () => { const on = heroBtn.getBoundingClientRect().bottom < (nav.offsetTop + nav.offsetHeight); if (on !== isOn()) on ? show() : hide();
      if (bar) { const b = on && !(foot && foot.getBoundingClientRect().top < innerHeight - 24); bar.classList.toggle('on', b); bar.inert = !b } };
    addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
    addEventListener('pagehide', () => { try { sessionStorage.setItem(KEY, isOn() ? '1' : '') } catch (e) {} });
  } else if (nav && cta) {
    let was = false; try { was = sessionStorage.getItem(KEY) === '1'; sessionStorage.removeItem(KEY) } catch (e) {}
    if (was && !calm.matches) {
      // arrive with it showing (no entrance), then let it leave once the page crossfade is over, so the navs never ghost
      nav.classList.add('cta-on', 'cta-still'); cta.inert = true;
      const go = () => requestAnimationFrame(() => requestAnimationFrame(hide));
      if ('onpagereveal' in window) addEventListener('pagereveal', e => e.viewTransition ? e.viewTransition.finished.then(go, go) : go(), { once: true });
      else go();
    }
  }
}
/* press list (company): cards and "더 보기" now live in js/press.js (articles come from the artifact db) */
/* scroll reveal: the content of each section rises in softly the first time it enters the viewport.
   Children are animated, never the section itself (sections cover the reveal footer, so fading them would show it through).
   Heroes are skipped; reduced motion skips everything. */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const els = [];
  // anything already on screen at load arrives with the page transition itself: no second, delayed rise
  const fold = innerHeight;
  document.querySelectorAll('body>section:not(.hero,.page-hero,.p-hero)').forEach(sec =>
    [...sec.children].forEach((el, i) => {
      if (el.getBoundingClientRect().top < fold) return;
      el.classList.add('rv'); el.style.setProperty('--rv-d', Math.min(i, 3) * 70 + 'ms'); els.push(el);
    }));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); io.unobserve(e.target);
  }), { rootMargin: '0px 0px -18% 0px' }); // 2026-12-09: was -8% - content rose while still at the very bottom edge; now it has to come up a little further
  els.forEach(el => io.observe(el));
  // jumped past (anchor link, fast fling): anything already above the viewport just shows, no animation
  let raf = 0;
  addEventListener('scroll', () => raf || (raf = requestAnimationFrame(() => {
    raf = 0;
    // end of the page: nothing may stay hidden just because it cannot be scrolled up to the trigger line
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) els.forEach(el => { if (!el.classList.contains('in')) { el.classList.add('in'); io.unobserve(el) } });
    els.forEach(el => { if (!el.classList.contains('in') && el.getBoundingClientRect().bottom < 0) { el.style.transition = 'none'; el.classList.add('in'); io.unobserve(el) } });
  })), { passive: true });
}

// Warm the product hero (home and company pages set window.__warm): fetch the intro video while the page is idle, or as soon
// as the pointer reaches a link to the product page, so that page plays from cache instead of downloading first.
// Kept in Cache Storage (the product page looks there first); where that is unavailable the plain fetch still fills the HTTP cache.
(() => {
  const w = window.__warm;
  if (!w || (navigator.connection && navigator.connection.saveData)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const webkit = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent));
  // one render per theme: pick by the page's text colour, exactly as the product page does
  const ink = getComputedStyle(document.body).color.match(/[\d.]+/g).map(Number), v = w[!document.documentElement.dataset.tone && 0.299 * ink[0] + 0.587 * ink[1] + 0.114 * ink[2] > 128 ? 'dark' : 'light']; // the red pages lead to a light product page
  const urls = reduce ? [w.still] : [v[(webkit ? 'hevc' : 'webm') + (devicePixelRatio < 1.5 ? '1' : '')], w.still]; // same choice as the product page (theme, codec, screen density)
  let started = false;
  const go = async () => {
    if (started) return; started = true;
    let store = null;
    try {
      store = await caches.open('aniai-media');
      for (const k of await store.keys()) if (!urls.some(u => k.url.endsWith(u))) store.delete(k); // older renders
    } catch {}
    for (const u of urls) {
      try { if (store) { if (!(await store.match(u))) await store.add(u); } else await fetch(u, { priority: 'low' }); } catch {}
    }
    // the intro photo under the hero: an off-screen image with the same srcset/sizes, so the browser picks and caches the same file
    if (w.img) { const im = new Image(); im.decoding = 'async'; im.sizes = w.sizes || '100vw'; im.srcset = w.img; }
  };
  const idle = () => (window.requestIdleCallback || (f => setTimeout(f, 1200)))(go, { timeout: 3000 });
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  document.querySelectorAll('a[href^="products.html"]').forEach(a => ['pointerenter', 'touchstart', 'focus'].forEach(t => a.addEventListener(t, go, { passive: true, once: true })));
})();
// footer copyright: the current year (2026-12-30). The year in the markup is only what shows without this script
(() => { const c = document.querySelector('footer .copy'), y = new Date().getFullYear(); if (c && y > 2026) c.textContent = c.textContent.replace(/20\d\d/, y); })();
// footer height for the rails beside it (css: body::after takes --foot-rail over the last --foot-h)
(() => { const f = document.querySelector('body>footer'); if (!f) return; const s = () => document.documentElement.style.setProperty('--foot-h', f.offsetHeight + 'px'); s(); if ('ResizeObserver' in window) new ResizeObserver(s).observe(f); })();

// Trials (2026-12-15): ?red / ?red=wine (html[data-tone], dark red; home and company only) and ?wide (html[data-wide], no grid lines + slim
// side padding; all three pages). Internal links carry the query, so a trial stays on from tab to tab. The product page ignores red but
// still passes it on.
{
  const s = new URLSearchParams(location.search), q = [s.has('red') ? (s.get('red') === 'wine' ? 'red=wine' : 'red') : '', s.has('wide') ? 'wide' : ''].filter(Boolean).join('&'); // 2026-12-16: red + wide are always on (head scripts; ?plain removed)
  if (q) document.querySelectorAll('a[href]').forEach(a => {
    const m = /^(index|company|products)\.html(#.*)?$/.exec(a.getAttribute('href'));
    if (m) a.setAttribute('href', m[1] + '.html?' + q + (m[2] || ''));
  });
}

// Loading cover (home and company; markup + skip rule right after <body>): shown until the hero picture is live, at least long enough for
// the glyph row to run once, then the panel lifts off the page. html.booting comes off as the lift starts, which lets the home kitchen begin.
(() => {
  const b = document.getElementById('boot'); if (!b) return;
  const ready = 'html.hero-ready,.p-hero .hero-fig:not(.loading),.kitchen.live,.kitchen.still,.company-worktop.is-live,.hero-globe.on,.page-hero:not(.p-hero) .hero-globe[style*="opacity"],html[data-tone][data-wide] .page-hero:not(.p-hero):not(.p-hero)'; // the last: company hero without a picture (2026-12-16) is ready at once
  const t0 = performance.now(), MIN = window.__bootQuick ? 650 : 1100, MAX = 6000, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The glyph row decodes rather than fades (2026-12-16): left to right, each slot flickers through random ramp glyphs for a moment,
  // dim, then locks on its own glyph at full strength - like a terminal settling. Reduced motion keeps the plain row (css).
  if (!calm) {
    const gs = [...b.querySelectorAll('.boot-g i')], fin = gs.map(i => i.textContent), R = ' .:-=+ox%#@·';
    const q = !!window.__bootQuick, base = q ? 30 : 110, step = q ? 38 : 72, dur = q ? 170 : 260, tick = 46;
    b.classList.add('scr'); gs.forEach(i => { i.textContent = ' '; });
    let last = -1e9;
    const run = now => {
      const t = now - t0, fresh = t - last >= tick; if (fresh) last = t;
      let done = true;
      gs.forEach((i, k) => {
        const a = base + k * step;
        if (t < a) { done = false; return; }
        if (t >= a + dur) { if (i.textContent !== fin[k]) { i.textContent = fin[k]; i.style.opacity = 1; } return; }
        done = false;
        if (fresh) { i.textContent = R[1 + Math.floor(Math.random() * (R.length - 1))]; i.style.opacity = (.28 + Math.random() * .34).toFixed(2); }
      });
      if (!done && b.isConnected) requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }
  const lift = () => {
    document.documentElement.classList.remove('booting');
    performance.mark('boot-lift'); window.__bootLift?.();
    b.classList.add(calm ? 'fade' : 'out');
    setTimeout(() => b.remove(), 900);
  };
  const poll = () => {
    const t = performance.now() - t0;
    if (t >= MAX || (t >= MIN && document.querySelector(ready))) lift(); else setTimeout(poll, 80);
  };
  poll();
})();

// Globe icon on the language button (2026-12-16): on hover the globe turns once about its axis - its two meridians sweep across and
// leave over the edge while the ones from the back come round - eased in and out (the site's --ease-in-out curve). The meridians are drawn
// as circle arcs through the poles (sagitta = 9 * sin(longitude)); at rest that is the same lens as before. Hover-capable pointers only,
// not with reduced motion; a hover mid-turn does not restart it.
(() => {
  const DUR = 900;
  const arc = lon => { const sg = 9 * Math.sin(lon); if (Math.abs(sg) < .05) return 'M12 3v18';
    const r = (sg * sg + 81) / (2 * Math.abs(sg)); return `M12 3A${r.toFixed(3)} ${r.toFixed(3)} 0 0 ${sg > 0 ? 1 : 0} 12 21`; };
  // meridians every 60 deg (2026-12-16 "regular, with one at the rim too"): at rest two at +-30 deg (the lens) plus the pair on the rim,
  // so as it turns a new one rolls in from the edge at the same spacing
  const MER = [30, 90, 150, 210, 270, 330].map(d => d * Math.PI / 180);
  const shape = a => 'M3 12h18' + MER.map(l => l + a).filter(l => Math.cos(l) > 1e-3).map(arc).join('');
  // cubic-bezier(.77,0,.175,1), solved for x by Newton steps
  const bez = (p1, p2) => t => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  const bx = bez(.77, .175), by = bez(0, 1), dbx = t => 3 * (1 - t) * (1 - t) * .77 + 6 * (1 - t) * t * (.175 - .77) + 3 * t * t * (1 - .175);
  const ease = x => { let t = x; for (let k = 0; k < 8; k++) { const d = dbx(t); if (Math.abs(d) < 1e-6) break; t -= (bx(t) - x) / d; t = Math.min(1, Math.max(0, t)); } return by(t); };
  const paths = [...document.querySelectorAll('.lang svg path, .menu-lang svg path')];
  paths.forEach(p => p.setAttribute('d', shape(0)));
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll('.lang').forEach(btn => {
    const p = btn.querySelector('svg path'); if (!p) return; let busy = false;
    btn.addEventListener('pointerenter', () => {
      if (busy || matchMedia('(prefers-reduced-motion: reduce)').matches) return; busy = true;
      const t0 = performance.now();
      const f = now => { const u = Math.min(1, (now - t0) / DUR); p.setAttribute('d', shape(Math.PI * ease(u)));
        if (u < 1) requestAnimationFrame(f); else { p.setAttribute('d', shape(0)); busy = false; } };
      requestAnimationFrame(f);
    });
  });
})();
/* ASCII text decode (2026-12-17, 회사 탭 "아스키 텍스트 애니메이션"): marked text ([data-ascii]) settles out of the glyph ramp, left to right, the
   way the loading cover and the film captions do. Every character is wrapped and keeps its own glyph in place (made transparent) while a ramp
   glyph sits over it, so nothing re-wraps or shifts; when done the original markup is put back (kerning intact). The hero's lines run as the
   page opens (after the loading cover), the others as they scroll into view. Reduced motion: nothing.
   data-ascii="hold" (2026-12-29, the copy on the products photo): kept out of sight until its turn, so the glyphs are how it arrives -
   it sits low on a photo that is already showing and would otherwise be read first and scrambled after; the second line follows the first */
{
  const els = [...document.querySelectorAll('[data-ascii]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm) {
    const RAMP = '.:-=+ox%#@·';
    const run = (el, D) => {
      if (el._dec) return; el._dec = 1; el.classList.remove('dc-hold');
      const saved = el.innerHTML, spans = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() && n.parentElement.getClientRects().length ? 1 : 2 });
      const nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
      /* (2026-12-29 "두줄 생겼다가 왔다갔다") one span per character loses the kerning, so a line grew and shrank as it settled and could wrap and unwrap.
         The settled layout is measured first and held: every character keeps its own width, the lines break where they already broke, nothing else may wrap */
      const block = e => { while (e !== el && getComputedStyle(e).display === 'inline') e = e.parentElement; return e };
      const brs = [...el.querySelectorAll('br')].filter(b => getComputedStyle(b).display !== 'none');
      const rg = document.createRange(); let prev = null;
      const plan = nodes.map(t => {
        const out = [], bl = block(t.parentElement); let i = 0;
        for (const ch of t.nodeValue) {
          rg.setStart(t, i); rg.setEnd(t, i += ch.length);
          const q = rg.getBoundingClientRect();
          if (/\s/.test(ch)) { out.push({ ch, sp: q.width }); continue }
          const soft = prev && prev.bl === bl && q.top - prev.top > q.height / 2 &&
            !(prev.t !== t && brs.some(b => prev.t.compareDocumentPosition(b) & 4 && t.compareDocumentPosition(b) & 2));
          out.push({ ch, w: q.width, soft }); prev = { t, bl, top: q.top };
        }
        return out;
      });
      nodes.forEach((t, k) => {
        const f = document.createDocumentFragment(), col = getComputedStyle(t.parentElement).color;
        plan[k].forEach((c, j) => {
          if (c.w === undefined) { // a space inside a line keeps its (kerned) width too; one at a line's end stays a plain space
            const nx = plan[k][j + 1]; if (!(c.sp && nx && nx.w !== undefined && !nx.soft)) { f.append(c.ch); return }
            const g = document.createElement('span'); g.className = 'dc'; g.textContent = ' '; g.style.width = c.sp + 'px'; f.append(g); return }
          if (c.soft) { const b = document.createElement('br'); b.style.setProperty('display', 'inline', 'important'); f.append(b) }
          const s = document.createElement('span'); s.className = 'dc sc'; s.textContent = c.ch; s.style.width = c.w + 'px'; s.style.setProperty('--dc', col); f.append(s); spans.push(s);
        });
        t.replaceWith(f);
      });
      el.classList.add('dc-on');
      const t0 = performance.now(), N = spans.length || 1, at = spans.map((s, i) => (i / N) * .78 + Math.random() * .22);
      let last = 0, done = false;
      const finish = () => { if (done) return; done = true; el._dec = 0; el.innerHTML = saved; el.classList.remove('dc-on') };
      const tick = now => {
        if (done) return;
        const q = (now - t0) / D;
        if (q >= 1) return finish();
        const flick = now - last > 45; if (flick) last = now;
        spans.forEach((s, i) => { if (q >= at[i]) { if (s.classList.contains('sc')) s.classList.remove('sc') } else if (flick) s.dataset.g = RAMP[(Math.random() * RAMP.length) | 0] });
        requestAnimationFrame(tick);
      };
      spans.forEach(s => s.dataset.g = RAMP[(Math.random() * RAMP.length) | 0]);
      requestAnimationFrame(tick); setTimeout(finish, D + 400);
      return finish;
    };
    window.__ascii = run; // the film captions use it too (products.html); returns a function that settles the text at once
    const hero = els.filter(e => e.closest('.page-hero')), rest = els.filter(e => !e.closest('.page-hero'));
    const go = () => hero.forEach((e, i) => setTimeout(() => run(e, e.tagName === 'H1' ? 900 : 760), i * 260));
    (function wait() { document.documentElement.classList.contains('booting') ? requestAnimationFrame(wait) : go() })();
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const t = e.target, p = t.tagName === 'P'; setTimeout(() => run(t, p ? 760 : 620), p && t.dataset.ascii === 'hold' ? 200 : 0) } }), { rootMargin: '0px 0px -18% 0px', threshold: 0 });
    rest.forEach(e => { if (e.dataset.ascii === 'hold') e.classList.add('dc-hold'); io.observe(e) });
  }
}
/* (2026-12-17 "브라우저에서 여니까 미디어로 안 연결돼") a second door to the press admin that does not depend on the viewer passing the URL hash:
   click the "미디어 / Press" heading on the company page three times in a row (within ~0.6 s). Only owners/editors can write there anyway */
{
  const h = document.getElementById('press-h');
  if (h) { let n = 0, t = 0; h.addEventListener('click', () => { const now = performance.now(); n = now - t < 600 ? n + 1 : 1; t = now; if (n >= 3) location.href = 'admin.html'; }); }
}

/* (2026-12-17) iOS keyboard and the bottom sheet: with the keyboard up, Safari shrinks the visual viewport and scrolls it to the field, so a sheet
   pinned to the layout viewport's bottom floated mid-screen with the page showing between it and the keyboard. While a sheet (≤600px) is open
   and the keyboard takes room, the sheet is fitted to the visible area instead: top at the visual viewport's top, height down to the keyboard. */
(()=>{const vv=window.visualViewport;if(!vv)return;const mq=matchMedia('(max-width:600px)');
  const fit=()=>{for(const d of document.querySelectorAll('dialog.dlg')){const kb=innerHeight-vv.height>120;
    if(d.open&&mq.matches&&kb){const g=10;Object.assign(d.style,{position:'fixed',top:(vv.offsetTop+g)+'px',bottom:'auto',margin:'0 10px',maxHeight:(vv.height-g*2)+'px',height:(vv.height-g*2)+'px'})}
    else if(d.style.top){for(const k of ['position','top','bottom','margin','maxHeight','height'])d.style[k]=''}}};
  vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);document.addEventListener('focusin',()=>setTimeout(fit,60));document.addEventListener('close',fit,true);
})();

/* (2026-12-17 "이거 하단 바 맞나") Safari's bottom toolbar takes its tint from the page (theme-color or what it samples near the edge): with the
   inquiry open it showed white or the wine of the Submit button under a dimmed page. While a dialog is open the tint is the dimmed page colour
   (the backdrop, zinc 950 at 64%, over the page background); on close it goes back to the page background. Pages without the meta get one. */
(()=>{if(document.getElementById('tc'))return;/* the products page keeps its own (head script) */let m=document.querySelector('meta[name=theme-color]');if(!m){m=document.createElement('meta');m.name='theme-color';document.head.appendChild(m)}
  const d=document.documentElement;
  const page=()=>getComputedStyle(d).backgroundColor;
  const set=()=>{m.content=page()};/* (same day) tinting for an open dialog was tried and dropped: iOS Safari 26 does not take the toolbar colour from theme-color there */
  window.__tcSet=set;
  for(const g of document.querySelectorAll('dialog.dlg'))new MutationObserver(set).observe(g,{attributes:true,attributeFilter:['open','class']});
  /* the page colour eases over ~0.8s (html.dusk): read it again when that ends, and on a few late beats in case the end event is missed */
  new MutationObserver(()=>{requestAnimationFrame(set);for(const t of [450,950,1500,2400])setTimeout(set,t)}).observe(d,{attributes:true,attributeFilter:['class']});
  d.addEventListener('transitionend',e=>{if(e.target===d)set()});
  set();
})();

/* (2026-12-31) US strip: this site is the one for Korea (kr.aniai.ai). A visitor whose IP is in the United States gets one line at the very top about
   buying Alpha Grill there, with a link to aniai.ai, in whichever language they are reading here. Nobody else sees it. The country comes from the
   site's own server, which gets it from the host's IP lookup (server/geo.js; <meta name="geo" content="/api/geo">); if that is missing or fails,
   no strip. Closing it keeps it closed. <meta name="geo-preview" content="US"> pretends a country so the draft can be reviewed from Korea -
   REMOVE BEFORE LAUNCH. The strip stays at the top while the page scrolls (Sue, 2026-12-31) and lies over
   the hero, so nothing shifts; the header is fixed right under it (--geo-y). */
(() => {
  const HOME = 'https://www.aniai.ai/', root = document.documentElement, nav = document.querySelector('header.nav');
  if (!nav) return;
  const meta = n => document.querySelector(`meta[name="${n}"]`)?.content, fake = meta('geo-preview');
  const get = (s, k) => { try { return s.getItem(k) } catch (e) { return null } }, put = (s, k, v) => { try { s.setItem(k, v) } catch (e) {} };
  const shut = fake ? sessionStorage : localStorage;
  if (get(shut, 'aniai-geo') === 'off') return;
  const country = async () => {
    if (fake) return fake;
    const url = meta('geo'), kept = get(sessionStorage, 'aniai-country');
    if (kept) return kept;
    if (url) try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2500) }), c = r.ok && (await r.json()).country;
      if (/^[A-Z]{2}$/.test(c || '')) { put(sessionStorage, 'aniai-country', c); return c }
    } catch (e) {}
    return '';
  };
  const show = () => {
    const bar = document.createElement('aside');
    bar.className = 'geo'; bar.lang = 'en-US'; bar.setAttribute('aria-label', 'For visitors in the US');
    bar.innerHTML = '<p><span class="geo-l">Interested in purchasing Alpha Grill in the US?</span><span class="geo-s">Buying Alpha Grill in the US?</span> <a class="geo-go" href="' + HOME + '"><span>See our US site</span><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3l4 4-4 4"/></svg></a></p>' +
      '<button type="button" class="geo-x" aria-label="Close"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>';
    nav.before(bar);
    let h = bar.offsetHeight, gone = false;
    /* --geo-y on <html> is the one number the rest reads: header, anchor offset, pinned films. They measure themselves again when it changes */
    const place = () => { root.style.setProperty('--geo-y', (gone ? 0 : h) + 'px'); window.__carLay && window.__carLay(); dispatchEvent(new Event('scroll')) };
    const size = () => { const was = h; h = bar.offsetHeight; if (h !== was) place() };
    const ease = () => { root.classList.add('geo-ease'); setTimeout(() => { root.classList.remove('geo-ease'); dispatchEvent(new Event('scroll')) }, 420) };
    const close = () => {
      if (gone) return; gone = true; put(shut, 'aniai-geo', 'off'); ease(); bar.classList.remove('in'); place();
      removeEventListener('resize', size); setTimeout(() => bar.remove(), 300);
    };
    bar.querySelector('.geo-x').addEventListener('click', close);
    addEventListener('resize', size);
    bar.offsetWidth; ease(); bar.classList.add('in'); place();
  };
  const ready = new Promise(ok => { const t = setInterval(() => { if (!root.classList.contains('booting')) { clearInterval(t); setTimeout(ok, 500) } }, 100) }); /* after the loading cover */
  Promise.all([country(), ready]).then(([c]) => { if (c === 'US') show() });
})();

/* press scale, one rule for everything that can be pressed (2026-12-31 "큰 아이템은 스케일양 적고 작은 아이템은 비교적 크게"):
   the pressed thing loses about PX pixels across its longer side, whatever its size, so a 40px icon goes to .94 and a 700px card to .994.
   The `scale` property is animated on its own, so it stacks on any transform the element already has.
   Down is quick, back is slower; a short click still gets HOLD ms, and a link that leaves the page stays pressed until it goes. Reduced motion: colour only.
   Colour (2026-12-31 "컬러도 살짝 미세하게"): one small step along with it, never a new hue. A filled thing takes a little of its own text colour, bare text or an icon sinks
   a little into the page, a picture dims a little, a mark (logo) thins a little */
(() => {
  const PX = 4, MOST = .06, LEAST = .005, DOWN = 90, UP = 280, HOLD = 120, EASE = 'cubic-bezier(.23,1,.32,1)';
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  if (!Element.prototype.animate) return;
  document.documentElement.classList.add('ps');
  // what moves is not always what is pressed: a link laid over a card or a row moves the card or the row
  const body = el => el.matches('.b-go,.q-b') ? el.closest('li') : el.matches('.pr-a') ? el.closest('.pr') : el.matches('.news li a') ? el.closest('li') : el;
  const find = t => {
    if (!t.closest) return null;
    const el = t.closest('a[href],button');
    if (el) return el.disabled || el.classList.contains('busy') ? null : body(el);
    const box = t.closest('label.agree'); // the tick box, not the whole line of text
    return box && box.querySelector('input[type=checkbox]');
  };
  const clear = c => /^transparent$|^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(c);
  // [element, end look] of the colour step
  const tint = (el, hit) => {
    if (el.matches('input')) return null;
    if (el.matches('.bento li')) return [el, { filter: 'brightness(.94)' }];
    if (el.matches('.logo,.logo-grid li')) return [el, { filter: 'opacity(.86)' }];
    const cs = getComputedStyle(el);
    if (!clear(cs.backgroundColor)) return [el, { backgroundColor: `color-mix(in srgb,${cs.color} ${el.matches('.pr') ? 3 : 8}%,${cs.backgroundColor})` }];
    const t = el.matches('li') ? hit : el; // a news row: its headline
    return [t, { color: `color-mix(in srgb,${getComputedStyle(t).color} 84%,var(--bg))` }];
  };
  let now = null;
  const letGo = p => {
    if (!p || p.up) return; p.up = true;
    clearTimeout(p.wait); if (!p.anim) return;
    setTimeout(() => p.anim.forEach(([el, a, k]) => { // from wherever it is now, back to its own look (a single keyframe: the end is whatever the page says)
      let from = getComputedStyle(el)[k]; if (from === 'none') from = k === 'scale' ? '1' : from;
      a.cancel(); el.animate([{ [k]: from, offset: 0 }], { duration: UP, easing: EASE });
    }), Math.max(0, HOLD - (performance.now() - p.t0)));
  };
  const push = p => {
    const w = Math.max(p.el.offsetWidth || 0, p.el.offsetHeight || 0); if (!w) return;
    p.t0 = performance.now(); p.anim = [];
    const go = (el, look) => { const k = Object.keys(look)[0]; p.anim.push([el, el.animate([{ [k]: look[k], offset: 1 }], { duration: DOWN, easing: EASE, fill: 'forwards' }), k]) };
    const c = tint(p.el, p.hit); if (c) go(...c);
    if (!calm.matches) go(p.el, { scale: String(1 - Math.min(MOST, Math.max(LEAST, PX / w))) });
  };
  document.addEventListener('pointerdown', e => {
    if (e.button) return;
    const el = find(e.target); if (!el) return;
    letGo(now);
    const p = now = { el, hit: e.target.closest('a[href],button') || el, up: false, anim: null, t0: 0, wait: 0 };
    // a finger may be starting to scroll: wait a moment, and the browser cancels the press if it is
    if (e.pointerType === 'touch') p.wait = setTimeout(() => push(p), 60); else push(p);
  }, true);
  document.addEventListener('pointerup', () => { const p = now; if (p && !p.anim && !p.up) { clearTimeout(p.wait); push(p) } if (p) p.soft = setTimeout(() => { letGo(p); if (now === p) now = null }, 0) }, true);
  document.addEventListener('pointercancel', () => { letGo(now); now = null }, true);
  document.addEventListener('dragstart', () => { letGo(now); now = null }, true);
  document.addEventListener('click', e => { // runs before the timer above: a same-tab link to another page keeps its pressed look
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || !now || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    const u = new URL(a.href, location.href);
    if (/^https?:$/.test(u.protocol) && u.origin + u.pathname + u.search !== location.origin + location.pathname + location.search) { clearTimeout(now.soft); const p = now; setTimeout(() => letGo(p), 3000) }
  });
  addEventListener('pageshow', () => { letGo(now); now = null });
})();
