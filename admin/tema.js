/* ÓRALE PADRE · admin · tema claro / noche
   Va en la cabecera, antes de pintar, para que no haya fogonazo. Se recuerda en este navegador; «auto» sigue al equipo. */
(function () {
  'use strict';
  const R = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
  const lee = () => { try { return localStorage.getItem('op-admin-tema') || 'auto'; } catch (e) { return 'auto'; } };
  const pon = () => { const t = lee(), n = t === 'noche' || t === 'auto' && mq.matches; R.dataset.tema = n ? 'noche' : 'claro';
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = n ? '#150E12' : '#FFFFFF'; return n; };
  pon(); mq.addEventListener('change', pon);
  window.OPtema = { lee, es: () => R.dataset.tema, pon(t) { try { localStorage.setItem('op-admin-tema', t); } catch (e) {} pon(); } };
})();
