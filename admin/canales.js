/* ÓRALE PADRE · admin · Precios por canal
   En Uber y Glovo la carta va más cara que en sala. Para no inflar el coste de producto del delivery
   (ni hacer que su food cost parezca mejor de lo que es), aquí se mide la diferencia con las ventas
   reales: lo cobrado por cada producto en delivery (detalle diario de Uber/Glovo) frente a su precio
   en la carta del local. Si no hay datos, usa el «recargo_pct» de Delivery → Ajustes (o 0 %).

   OP.preciosCanal(ids, dias=60) → {
     recargo: { uber: 1.18, glovo: 1.22 },        // precio delivery ÷ precio sala
     medido:  { uber: true, glovo: false },       // si sale de datos reales
     muestra: { uber: 412, glovo: 0 },            // unidades usadas para medirlo
     precio(nombre, canal) → céntimos con IVA por unidad (media real) o null,
     sala(nombre) → precio de carta del local (céntimos) o null,
     precioCanal(nombre, canal, precioSala) → { cent, real }   // real o estimado con el recargo
   } */
(function () {
  'use strict';
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, '').replace(/^(burro|burrito)\s+/, '').replace(/\s+x\s*\d+$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const CANALES = ['uber', 'glovo'];
  const CACHE = {};
  { window.OP.limpiarCanales = () => Object.keys(CACHE).forEach(k => delete CACHE[k]); }

  async function preciosCanal(ids, dias = 60) {
    const clave = ids.slice().sort().join(',') + '|' + dias;
    if (CACHE[clave] && Date.now() - CACHE[clave].t < 10 * 60e3) return CACHE[clave].v;
    const api = window.OP.api;
    const h = new Date(), d = new Date(); d.setDate(d.getDate() - dias);
    const f = x => x.toLocaleDateString('sv-SE');
    const [cartas, filas, aj] = await Promise.all([
      Promise.all(ids.map(id => api.carta(id).catch(() => ({ productos: [] })))),
      api.deliveryEntre(f(d), f(h)).catch(() => []),
      api.ajustesDelivery().catch(() => ({}))]);

    // Precio de sala por local y nombre (el de la carta; si hay precio distinto para comer en sala, ése).
    const S = {}, SG = new Map();
    cartas.forEach((c, i) => { const m = S[ids[i]] = new Map();
      (c.productos || []).forEach(p => { const n = norm(p.nombre); const pr = Number.isInteger(p.precio_local) ? p.precio_local : p.precio;
        if (!n || !(pr > 0)) return; if (!m.has(n)) m.set(n, pr); if (!SG.has(n)) SG.set(n, pr); }); });
    const busca = (m, n) => { if (!m || !n) return null; if (m.has(n)) return m.get(n);
      for (const [k, v] of m) if (k.length > 5 && (n.startsWith(k + ' ') || k.startsWith(n + ' '))) return v; return null; };
    const salaDe = (local, n) => busca(S[local], n) ?? busca(SG, n);

    const P = new Map(); const R = {}; CANALES.forEach(c => R[c] = { eur: 0, ref: 0, uds: 0 });
    filas.filter(r => ids.includes(r.local) && R[r.plataforma]).forEach(r => ((r.detalle && r.detalle.productos) || []).forEach(x => {
      const n = norm(x.nombre || x.producto); const uds = +(x.uds || x.unidades || 0); const eur = Math.round((+x.ventas_eur || 0) * 100);
      if (!n || !(uds > 0) || !(eur > 0)) return;
      const o = P.get(n) || {}; const c = o[r.plataforma] = o[r.plataforma] || { uds: 0, eur: 0 }; c.uds += uds; c.eur += eur; P.set(n, o);
      const pr = salaDe(r.local, n); if (pr) { const k = R[r.plataforma]; k.eur += eur; k.ref += uds * pr; k.uds += uds; }
    }));

    const recargo = {}, medido = {}, muestra = {};
    CANALES.forEach(c => { const k = R[c]; medido[c] = k.uds >= 20 && k.ref > 0; muestra[c] = k.uds;
      const manual = 1 + (+((aj && aj[c]) || {}).recargo_pct || 0) / 100;
      // Un recargo medido fuera de 0,8–1,8 suele ser un emparejado de nombres malo: se ignora.
      const r = medido[c] ? k.eur / k.ref : null;
      if (r != null && r >= 0.8 && r <= 1.8) recargo[c] = r; else { recargo[c] = manual; medido[c] = false; } });

    const precio = (nombre, canal) => { const n = norm(nombre); let o = P.get(n);
      if (!o) for (const [k, v] of P) if (k.length > 5 && (n.startsWith(k + ' ') || k.startsWith(n + ' '))) { o = v; break; }
      const c = o && o[canal]; return c && c.uds >= 2 ? Math.round(c.eur / c.uds) : null; };
    const v = { recargo, medido, muestra, precio,
      sala: nombre => busca(SG, norm(nombre)),
      precioCanal: (nombre, canal, precioSala) => { if (canal === 'local' || !canal) return { cent: precioSala, real: true };
        const p = precio(nombre, canal); return p ? { cent: p, real: true } : { cent: Math.round((precioSala || 0) * (recargo[canal] || 1)), real: false }; } };
    CACHE[clave] = { t: Date.now(), v };
    return v;
  }

  // Texto corto para notas: «Uber +18 % · Glovo +22 % sobre sala».
  function textoRecargo(pc) {
    if (!pc) return '';
    return CANALES.map(c => { const r = pc.recargo[c]; const d = Math.round((r - 1) * 100);
      return `${c === 'uber' ? 'Uber' : 'Glovo'} ${d >= 0 ? '+' : '−'}${Math.abs(d)} %${pc.medido[c] ? '' : ' (sin datos, ajuste manual)'}`; }).join(' · ') + ' sobre el precio de sala';
  }

  window.OP = window.OP || {};
  window.OP.preciosCanal = preciosCanal;
  window.OP.textoRecargo = textoRecargo;
})();
