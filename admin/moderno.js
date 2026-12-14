/* ÓRALE PADRE · admin · toques de app moderna (sin cambiar cómo se colocan las cosas)
   · Las cifras grandes de las tarjetas (Panel, Análisis, Escandallos…) cuentan hacia arriba al aparecer.
   · Cada sección entra con una animación suave al abrirla. Se respeta «reducir movimiento» del sistema. */
(function () {
  'use strict';
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const NUM = /-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?/;
  const fmt = (n, dec, miles) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: miles });
  function cuenta(el) {
    if (el.dataset.opc === el.textContent) return;
    if (el._opFin && el.textContent !== el._opFin) el._opId = (el._opId || 0) + 1;   // la sección ha puesto otra cifra: se anima la nueva
    const txt = el.textContent, m = txt.match(NUM); if (!m || el.children.length) { el.dataset.opc = txt; return; }
    const tok = m[0], dec = (tok.split(',')[1] || '').length, fin = parseFloat(tok.replace(/\./g, '').replace(',', '.'));
    if (!isFinite(fin) || Math.abs(fin) < 2) { el.dataset.opc = txt; return; }
    const ini = Date.now(), dur = 650, pre = txt.slice(0, m.index), pos = txt.slice(m.index + tok.length), miles = tok.includes('.') || Math.abs(fin) >= 10000;
    const id = (el._opId || 0) + 1; el._opId = id; el._opFin = txt;
    const paso = () => { if (el._opId !== id) return; const t = Math.min(1, (Date.now() - ini) / dur), e = 1 - Math.pow(1 - t, 3);
      const v = t < 1 ? pre + fmt(fin * e, dec, miles) + pos : txt; el.dataset.opc = v; el.textContent = v;
      if (t < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
  const SEL = '.pk > b, .kpi > b, .rc-tile > b, .gp-canal b';
  const mira = new MutationObserver(ms => { const vistos = new Set();
    ms.forEach(m => { const n = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!n) return;
      (n.matches && n.matches(SEL) ? [n] : [...(n.querySelectorAll ? n.querySelectorAll(SEL) : [])]).forEach(x => vistos.add(x)); });
    vistos.forEach(cuenta); });
  const arranca = () => {
    mira.observe(document.querySelector('main') || document.body, { childList: true, subtree: true, characterData: true });
    // Animación de entrada cuando una sección deja de estar oculta
    new MutationObserver(ms => ms.forEach(m => { const s = m.target; if (m.attributeName === 'hidden' && !s.hidden && s.classList.contains('sec')) {
      s.classList.remove('op-entra'); void s.offsetWidth; s.classList.add('op-entra'); setTimeout(() => s.classList.remove('op-entra'), 900); } }))
      .observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arranca); else arranca();
})();
