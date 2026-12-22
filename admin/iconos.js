/* ÓRALE PADRE · admin · iconos propios (mismo trazo que el menú) en lugar de emojis, que cambian en cada aparato.
   OP.ico('fuego') → <svg>. Si el nombre no existe, sale el de «idea». */
(function () {
  'use strict';
  const P = {
    fuego: 'M12 22a7 7 0 007-7c0-4-3-5.5-4-9-2 1-3 3-3 5-1-.8-1.6-2-1.6-3.4C7.6 9.4 5 11.8 5 15a7 7 0 007 7zM12 22a3 3 0 003-3c0-1.8-1.5-2.6-3-4.5-1.5 1.9-3 2.7-3 4.5a3 3 0 003 3z',
    diana: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
    pareja: 'M9 15a6 6 0 100-12 6 6 0 000 12zM15 21a6 6 0 100-12 6 6 0 000 12z',
    sube: 'M3 17l6-6 4 4 8-8M15 7h6v6', baja: 'M3 7l6 6 4-4 8 8M15 17h6v-6',
    uno: 'M12 21a9 9 0 100-18 9 9 0 000 18zM10 9l2.5-1.5V16.5',
    regalo: 'M3 8h18v4H3zM5 12h14v9H5zM12 8v13M12 8C10 3 5.5 4 7 7c.6 1 3 1 5 1zM12 8c2-5 6.5-4 5-1-.6 1-3 1-5 1z',
    rayo: 'M13 2L4 14h7l-1 8 9-12h-7z',
    persona: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8',
    fiesta: 'M4 20l5-13 8 8zM14 5c1-2 3-2 3-4M18 9c2 0 2-2 4-2M15 8l3-3M20 14h.01M10 3h.01',
    ticket: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
    copa: 'M7 4h10v5a5 5 0 01-10 0zM7 6H3c0 3 1.5 5 4.5 5M17 6h4c0 3-1.5 5-4.5 5M12 14v4M8 21h8M9.5 21c0-2 1-3 2.5-3s2.5 1 2.5 3',
    meta: 'M5 22V3M5 4h13l-3 4 3 4H5', burrito: 'M5 19a4.5 4.5 0 010-6.5L12.5 5A4.5 4.5 0 0119 11.5L11.5 19A4.5 4.5 0 015 19zM9 9l6 6M6 12c2 .5 5 3.5 6 6',
    estrella: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    joya: 'M6 3h12l4 6-10 12L2 9zM2 9h20M9 9l3 12 3-12-3-6z', dia: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
    moto: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4M17 19a2 2 0 100-4 2 2 0 000 4',
    ojo: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
    bien: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.5l2.7 2.7L16 9.5',
    grafica: 'M3 3v18h18M7 15l4-4 3 3 6-6', euro: 'M18 6.5A7 7 0 108 18.5a7 7 0 0010-1M3 10.5h10M3 14h9',
    carta: 'M4 4h16v16H4zM4 9h16M9 9v11', web: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    ajuste: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 100-4 2 2 0 000 4zM8 19a2 2 0 100-4 2 2 0 000 4z',
    idea: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z',
    tienda: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM10 20v-5h4v5',
    herramienta: 'M14.5 6.5a4 4 0 015-1l-2.5 2.5 1 2 2 1L22.5 8a4 4 0 01-5.5 5L8.5 21.5a2.1 2.1 0 01-3-3L14 10a4 4 0 01.5-3.5z',
    reloj: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', vaso: 'M6 8h12l-1.5 13h-9zM5 8h14M12 8l1.5-6H17',
  };
  window.OP.ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${(P[n] || P.idea)}"/></svg>`;
  window.OP.icoAy = P;
})();
