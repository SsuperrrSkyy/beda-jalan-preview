// Editorial sections: reveal on scroll, FAQ accordion, floating cards (tiny scroll parallax). No libraries.
export function initSections({ reduced }) {
  const els = document.querySelectorAll('[data-reveal]');
  if (reduced || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); }
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -4% 0px', threshold: 0 });
    els.forEach((e, i) => { e.style.setProperty('--d', (i % 3) * 50 + 'ms'); io.observe(e); });
  }
  for (const b of document.querySelectorAll('.faq button, .chat .q-bubble button')) {
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!open));
      document.getElementById(b.getAttribute('aria-controls')).hidden = open;
    });
  }
  const floats = [...document.querySelectorAll('[data-float]')];
  const floatWrap = floats[0]?.closest('.floaty');
  if (!reduced && floats.length) {
    let ticking = false, inView = !('IntersectionObserver' in window);
    const run = () => {
      ticking = false;
      if (!inView) return;
      const ih = innerHeight;
      // Strict Read-all -> Write-all to avoid read/write layout thrashing across cards
      const rects = floats.map((f) => f.getBoundingClientRect());
      for (let i = 0; i < floats.length; i++) {
        const r = rects[i];
        if (r.bottom < -100 || r.top > ih + 100) continue;
        const f = floats[i];
        const k = ((r.top + r.height / 2) / ih - 0.5) * +f.dataset.float;
        f.style.transform = `translate3d(0,${k.toFixed(1)}px,0) rotate(${(f.classList.contains('ui-chip') ? 3 : -2.5) + k * 0.05}deg)`;
      }
    };
    const onScroll = () => { if (inView && !ticking) { ticking = true; requestAnimationFrame(run); } };
    if (floatWrap && 'IntersectionObserver' in window) {
      const fio = new IntersectionObserver((es) => {
        const vis = es[es.length - 1].isIntersecting;
        if (vis === inView) return;
        inView = vis;
        floatWrap.classList.toggle('active', inView);
        if (inView) onScroll();
      }, { rootMargin: '160px 0px' });
      fio.observe(floatWrap);
    } else if (floatWrap) {
      floatWrap.classList.add('active');
    }
    addEventListener('scroll', onScroll, { passive: true });
    if (inView) run();
  }
}
