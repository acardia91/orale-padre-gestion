/* Órale Padre · admin · 24/12/2026 · Mide lo que hay en pantalla y lo adapta (ver pantallas.css).
   No toca datos: sólo pone clases y el nombre de la columna en cada celda. */
(() => {
  const TIRAS = '.pestanas,.ind,#pn-rapidas,.periodo,.cv-areas,.ev-seg,.tabla-wrap,table.tabla,.fichas thead tr';
  const contenido = document.querySelector('.contenido'); if (!contenido) return;
  const visible = e => e.offsetParent !== null || e.getClientRects().length > 0;
  const texto = e => e.textContent.replace(/\s+/g, ' ').trim();

  // ── Tablas ──
  function rotula(t) {
    const cab = t.tHead && t.tHead.rows[t.tHead.rows.length - 1]; const L = [];
    if (cab) for (const c of cab.cells) for (let i = 0; i < c.colSpan; i++) L.push(texto(c).replace(/[▾▴↑↓]/g, '').trim());
    for (const cuerpo of [...t.tBodies, ...(t.tFoot ? [t.tFoot] : [])]) for (const tr of cuerpo.rows) {
      const C = [...tr.cells]; let col = 0; const sola = C.length === 1 && C[0].colSpan > 1;
      tr.classList.toggle('f-banda', sola && !C[0].querySelector('input,button,select,table') && (C[0].tagName === 'TH' || /tit|cab|grupo|sec/.test(tr.className) || texto(C[0]).length < 60 && cuerpo.rows.length > 1));
      tr.classList.toggle('f-nota', sola && !tr.classList.contains('f-banda'));
      if (!sola) {
        const tit = C.find(c => texto(c) || c.querySelector('input,select')) || C[0];
        for (const c of C) {
          const l = c.colSpan === 1 ? L[col] : ''; col += c.colSpan;
          const v = texto(c), ctl = c.querySelectorAll('input,select,textarea,button,a.b').length, media = c.querySelector('img');
          if (l && c !== tit) c.dataset.l = l; else c.removeAttribute('data-l');
          c.classList.toggle('f-tit', c === tit);
          c.classList.toggle('f-vacia', c !== tit && !ctl && !media && (!v || v === '—' || v === '–' && !l));
          c.classList.toggle('f-larga', c !== tit && (v.length > 34 && !c.classList.contains('num') || ctl > 1));
        }
      }
    }
  }
  function tablas() {
    const T = [...contenido.querySelectorAll('table.tabla')].filter(visible); if (!T.length) return;
    const movil = innerWidth <= 640;
    T.forEach(t => t.classList.remove('fichas', 'f-ord', 'fija'));
    const M = T.map(t => { const p = t.closest('.tabla-wrap') || t.parentElement, e = getComputedStyle(p), hueco = p.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight);
      return { t, sobra: Math.max(t.scrollWidth - t.clientWidth, p.scrollWidth - p.clientWidth, t.getBoundingClientRect().width - hueco) }; });
    for (const { t, sobra } of M) { if (sobra <= 6) continue;
      if (movil && t.tHead) { rotula(t); t.classList.add('fichas'); if (t.tHead.querySelector('.ord')) t.classList.add('f-ord'); }
      else t.classList.add('fija'); }
  }

  // ── Tiras: ¿queda algo a los lados? ──
  function borde(e) {
    const o = getComputedStyle(e).overflowX, d = (o === 'auto' || o === 'scroll') ? e.scrollWidth - e.clientWidth : 0;
    e.classList.toggle('hay-der', d > 6 && e.scrollLeft < d - 6); e.classList.toggle('hay-izq', d > 6 && e.scrollLeft > 6);
  }
  const tiras = () => contenido.querySelectorAll(TIRAS).forEach(e => visible(e) && borde(e));
  contenido.addEventListener('scroll', e => { if (e.target.matches && e.target.matches(TIRAS)) borde(e.target); }, true);

  // ── Etiquetas de los gráficos por meses y días ──
  function etiquetas() {
    for (const g of contenido.querySelectorAll('.an-cols')) { if (!visible(g)) continue;
      const C = [...g.children], E = C.map(c => c.querySelector('em')); if (!E[0]) continue;
      const w = Math.max(...E.map(e => e ? e.scrollWidth : 0)) + 6, k = Math.max(1, Math.ceil(w / (g.clientWidth / C.length)));
      C.forEach((c, i) => c.classList.toggle('sin-etq', (C.length - 1 - i) % k !== 0)); }
  }

  let pedido = 0, ancho = innerWidth;
  const ajusta = () => { pedido = 0; tablas(); etiquetas(); tiras(); };
  const pide = () => { if (!pedido) pedido = requestAnimationFrame(ajusta); };
  new MutationObserver(M => { if (M.some(m => m.type === 'attributes' || m.addedNodes.length)) pide(); })
    .observe(contenido, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  addEventListener('resize', () => { if (innerWidth !== ancho) { ancho = innerWidth; pide(); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pide);
  pide();
})();
