// Optional presentation enhancement. No Firebase calls, record mutations or external dependencies.
export function initMotion(scope) {
  const href = new URL('./motion.css', import.meta.url).href;
  if (![...document.querySelectorAll('link[rel=stylesheet]')].some(link => link.href === href)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.append(link);
  }
  if (scope !== 'public' || !window.IntersectionObserver || !window.MutationObserver || !Element.prototype.animate) return;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new WeakSet(), animations = new Set();
  // Never hide content in advance: if JS or IntersectionObserver fails, it remains readable.
  function reveal(node, index = 0) {
    if (seen.has(node)) return;
    seen.add(node);
    if (preference.matches || !node.isConnected) return;
    const effect = node.animate([
      { opacity: 0.18, translate: '0 24px' },
      { opacity: 1, translate: '0 0' }
    ], { duration: 650, delay: Math.min(index, 4) * 45, fill: 'backwards', easing: 'cubic-bezier(.22,.7,.25,1)' });
    animations.add(effect);
    effect.onfinish = effect.oncancel = () => animations.delete(effect);
  }
  preference.addEventListener?.('change', event => {
    if (event.matches) for (const animation of animations) animation.cancel();
  });
  const observer = new IntersectionObserver(entries => {
    let i = 0;
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      reveal(entry.target, i++);
    }
  }, { threshold: 0.01, rootMargin: '0px 0px -12px 0px' });
  const watch = node => { if (!seen.has(node)) observer.observe(node); };
  // Select small sections, not their parents and children simultaneously.
  document.querySelectorAll('.hero-copy, .hero-art, .page-intro, .about > div, .section-head, .steps > article, .contact .wrap, .commission-section .center').forEach(watch);
  for (const id of ['featured-gallery','full-gallery','service-list']) {
    const target = document.getElementById(id);
    if (!target) continue;
    const watchCards = () => [...target.children].filter(node => node.matches('figure, article')).forEach(watch);
    watchCards();
    const changes = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) if (node.nodeType === 1) observer.unobserve(node);
        for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('figure, article')) watch(node);
      }
    });
    changes.observe(target, { childList: true });
  }
}
