/* ÓRALE PADRE · admin · tema claro/noche, paso entre secciones e índice de las páginas largas */
(function () {
  'use strict';
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* ── Claro / noche: el cambio se abre en círculo desde el botón ── */
  document.querySelectorAll('[data-tema-btn]').forEach(b => { b.onclick = e => {
    const nuevo = OPtema.es() === 'noche' ? 'claro' : 'noche', r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!document.startViewTransition || calma) return OPtema.pon(nuevo);
    const R = document.documentElement; R.classList.add('tema-va'); const v = document.startViewTransition(() => OPtema.pon(nuevo));
    v.ready.then(() => R.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    v.finished.finally(() => R.classList.remove('tema-va')); }; });

  /* ── Paso de una sección a otra: lo llama admin.js ── */
  let primera = true;
  window.OP.transicion = fn => { if (primera || calma || !document.startViewTransition || document.hidden || document.documentElement.classList.contains('tema-va')) { primera = false; fn(); return; }
    const v = document.startViewTransition(fn); v.ready.catch(() => {}); v.finished.catch(() => {}); return v.updateCallbackDone.catch(() => {}); };

  /* ── Índice: en las páginas de más de dos pantallas y media ── */
  const main = document.querySelector('main'); let ind = null, H = [], turno = 0;
  const titulo = h => { const c = h.cloneNode(true); c.querySelectorAll('small,span,em,button').forEach(x => x.remove()); return c.textContent.trim().split(/[:·(]/)[0].trim(); };
  function indice() {
    const s = [...main.querySelectorAll('.sec')].find(x => !x.hidden); if (!s) return;
    const L = [...s.querySelectorAll('h2')].filter(h => h.offsetParent && !h.closest('dialog,.dlg,details:not([open]),#a-busca,.pv-ficha')).map(h => ({ h, t: titulo(h) })).filter(x => x.t && x.t.length < 34);
    const largo = s.scrollHeight > innerHeight * 2.5 && L.length >= 4;
    if (!largo) { if (ind) ind.remove(); ind = null; H = []; return; }
    const firma = s.dataset.sec + L.map(x => x.t).join('|'); H = L; if (ind && ind.isConnected && ind.dataset.f === firma) { mira(); return; }
    if (ind) ind.remove(); ind = document.createElement('nav'); ind.className = 'ind'; ind.setAttribute('aria-label', 'En esta página'); ind.dataset.f = firma;
    ind.innerHTML = L.map((x, i) => `<button type="button" data-i="${i}"></button>`).join(''); [...ind.children].forEach((b, i) => { b.textContent = L[i].t; });
    ind.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const h = H[+b.dataset.i].h; scrollTo({ top: h.getBoundingClientRect().top + scrollY - 140, behavior: calma ? 'auto' : 'smooth' }); };
    const cab = s.querySelector(':scope > .cab'); cab ? cab.after(ind) : s.prepend(ind); mira();
  }
  let act = -1;
  function mira() { if (!ind || !H.length) return; ind.classList.toggle('ver', scrollY > 260); let k = -1; H.forEach((x, i) => { if (x.h.isConnected && x.h.getBoundingClientRect().top < 175) k = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) k = H.length - 1;
    [...ind.children].forEach((b, i) => { b.classList.toggle('on', i === k); if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    if (k !== act) { act = k; const b = ind.children[Math.max(0, k)]; if (b) ind.scrollTo({ left: b.offsetLeft - ind.clientWidth / 2 + b.offsetWidth / 2, behavior: calma ? 'auto' : 'smooth' }); } }
  const luego = () => { clearTimeout(turno); turno = setTimeout(indice, 450); };
  new MutationObserver(ms => { if (ms.some(m => !(ind && (m.target === ind || ind.contains(m.target))) && ![...m.addedNodes, ...m.removedNodes].every(n => n === ind))) luego(); }).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  let marco = 0; addEventListener('scroll', () => { if (!marco) marco = requestAnimationFrame(() => { marco = 0; mira(); }); }, { passive: true }); addEventListener('resize', luego);
})();
