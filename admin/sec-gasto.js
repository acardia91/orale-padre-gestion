/* ÓRALE PADRE · admin · Gasto en producto
   A dónde se va el dinero de materia prima: por familia, por producto, por canal y por local, con el coste
   de cada escandallo (costes_producto) y las ventas reales (TPV, Last App y el detalle de Uber/Glovo).
   Lo vendido sin escandallo se estima con el % de Delivery → Ajustes y se enseña aparte.
   Termina en recomendaciones: qué subir de precio, qué familias pesan de más, dónde se compra más caro
   lo mismo y cuánto falta por escandallar. Se abre desde la tarjeta «Gasto en producto» del Panel. */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pc = (a, b) => b ? a * 100 / b : 0;
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES') + ' €';
  const f = d => d.toLocaleDateString('sv-SE');
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').split('·')[0].replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(burro|burrito) /, '');
  const ENVASE_PEDIDO = 33;   // céntimos por pedido de delivery: bolsa kraft 0,135 + envase 0,145 + tarrina 0,035 + servilleta 0,011 (hoja de costes 14/12)
  const OBJ = 30;            // food cost objetivo (%)
  // Mejores precios encontrados (hoja de costes 14/12): patrón del nombre, locales a los que aplica ('' = Keico, todos menos Sevilla Este), precio actual, alternativa, dónde.
  const ALT = [
    [/^coca cola( zero)?$/, 'keico', 64.9, 58.5, 'CCEP directo (lo que paga Sevilla Este)'],
    [/^fanta/, 'keico', 57.9, 45.3, 'CCEP directo (lo que paga Sevilla Este)'],
    [/^aquarius/, 'keico', 76.8, 65.9, 'CCEP directo (lo que paga Sevilla Este)'],
    [/^nestea/, 'keico', 68.0, 45.0, 'Makro, Fuze Tea limón (confirmar que sirve como Nestea)'],
    [/^nestea|fuze/, 'sevilla-este', 58.0, 45.0, 'Makro, Fuze Tea limón'],
    [/^coca cola( zero)?$/, 'sevilla-este', 58.5, 49.0, 'Makro, Pepsi Max (cambio de marca)'],
    [/desperados/, '*', 153.8, 124.0, 'Amazon caja 24 (Hispalense cobra más que la venta al público: pedir revisión)'],
    [/sin gluten/, 'sevilla-este', 139.0, 92.3, 'Morillo (lo que paga Tomares)'],
  ];

  let LOCAL, LOCALES = [], periodo = '28', FICHAS = {}, PCT = 30, canalSel = '', RC = null;
  // Lo que no tiene escandallo se estima al PCT % del precio de SALA: en Uber/Glovo el precio es más alto
  // y estimar sobre él inflaría el gasto (y el plato cuesta lo mismo se venda donde se venda).
  const estDe = (x, b) => x.canal === 'local' ? b * PCT / 100
    : (x.fi && x.fi.precio ? x.uds * x.fi.precio / 1.1 : b / ((RC && RC.recargo[x.canal]) || 1)) * PCT / 100;
  const ids = () => LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');

  async function fichas() {
    await Promise.all(ids().map(async id => { if (FICHAS[id]) return;
      const [c, cs] = await Promise.all([api.carta(id).catch(() => ({ productos: [], categorias: [] })), api.costes(id).catch(() => ({}))]);
      const cat = {}; (c.categorias || []).forEach(k => (k.productos || []).forEach(pid => { if (!cat[pid] && !/promo|3x2/i.test(k.nombre)) cat[pid] = k.nombre; }));
      const m = new Map(); (c.productos || []).forEach(p => { const k = norm(p.nombre); if (!k || m.has(k)) return; const co = cs[p.id];
        m.set(k, { id: p.id, nombre: p.nombre, precio: p.precio, coste: co && co.coste != null ? co.coste : null, fuente: co && co.fuente, cat: cat[p.id] || 'Otros' }); });
      FICHAS[id] = m; }));
  }
  function ficha(local, nombre) {
    const k = norm(nombre); const busca = m => { if (!m) return null; if (m.has(k)) return m.get(k); for (const [n, v] of m) if (n.length > 5 && (k.startsWith(n + ' ') || n.startsWith(k + ' ') || k.includes(n))) return v; return null; };
    return busca(FICHAS[local]) || ids().map(i => busca(FICHAS[i])).find(Boolean) || null;
  }
  function rango(p) {
    const h = new Date(); h.setHours(0, 0, 0, 0);
    if (p === 'mes') return [new Date(h.getFullYear(), h.getMonth(), 1), h];
    if (p === 'mesant') return [new Date(h.getFullYear(), h.getMonth() - 1, 1), new Date(h.getFullYear(), h.getMonth(), 1)];
    const d = new Date(h); d.setDate(d.getDate() - +p); return [d, h];
  }
  async function lineas(d, h) {
    const L = [];
    const pon = (local, canal, nombre, uds, imp) => { if (!uds || !imp || /^(a nombre|varios|descuento|propina|parte \d)/i.test(nombre)) return; L.push({ local, canal, nombre, uds, imp, fi: ficha(local, nombre) }); };
    await Promise.all(ids().map(async id => {
      const pr = await api.productosImportados(id, d.toISOString(), h.toISOString());
      pr.forEach(r => { const a = new Date(r.desde + 'T00:00'), b = new Date(r.hasta + 'T00:00'); const tot = Math.max(1, (b - a) / 86400000); const fr = Math.max(0, (Math.min(b, h) - Math.max(a, d)) / 86400000) / tot; if (fr > 0) pon(id, 'local', r.producto, r.unidades * fr, r.importe * fr); });
      (await api.ticketsEntre(id, d.toISOString(), h.toISOString())).filter(t => !t.anulado).forEach(t => (t.lineas || []).forEach(l => pon(id, 'local', l.nombre, +l.cantidad, +l.unitario * +l.cantidad)));
    }));
    const dr = (await api.deliveryEntre(f(d), f(new Date(h.getTime() - 86400000)))).filter(r => ids().includes(r.local));
    dr.forEach(r => ((r.detalle && r.detalle.productos) || []).forEach(x => pon(r.local, r.plataforma, x.nombre || x.producto, +(x.uds || x.unidades || 0), Math.round((+x.ventas_eur || 0) * 100))));
    // Lo vendido en Uber y Glovo sin lista de productos también gasta producto: se estima (como en el Panel).
    dr.forEach(r => { const con = ((r.detalle && r.detalle.productos) || []).reduce((s, x) => s + Math.round((+x.ventas_eur || 0) * 100), 0); const resto = (+r.ventas || 0) - con;
      if (resto > 0) L.push({ local: r.local, canal: r.plataforma, nombre: 'Sin detalle de productos', uds: 0, imp: resto, fi: null, sd: true }); });
    const pedidosDel = dr.reduce((s, r) => s + (+r.pedidos || 0), 0);
    return { L, pedidosDel };
  }
  function suma(L) {
    let base = 0, real = 0, baseReal = 0, est = 0;
    L.forEach(x => { const b = x.imp / 1.1; base += b; if (x.fi && x.fi.coste != null) { real += x.uds * x.fi.coste; baseReal += b; } else est += estDe(x, b); });
    return { base, real, baseReal, est, gasto: real + est, fc: pc(real + est, base), fcReal: pc(real, baseReal), cob: pc(baseReal, base) };
  }

  async function cargar() {
    $('#gp-error').hidden = true; $('#gp-cuerpo').classList.add('cargando');
    document.querySelectorAll('[data-gpper]').forEach(b => b.classList.toggle('activa', b.dataset.gpper === periodo));
    try {
      try { const aj = await api.ajustesDelivery(); if (aj && aj.coste_pct_sin_detalle != null) PCT = +aj.coste_pct_sin_detalle; } catch (e) {}
      FICHAS = {};   // las lecturas ya están en la caché común: así un coste recién cambiado se ve al volver
      await fichas();
      RC = await window.OP.preciosCanal(ids(), 60).catch(() => null);
      const [d, h] = rango(periodo); const dur = h - d; const dA = new Date(d.getTime() - dur);
      const [act, ant] = await Promise.all([lineas(d, h), lineas(dA, d)]);
      pinta(act, ant, d, h);
    } catch (ex) { console.error(ex); $('#gp-error').textContent = mensajeError(ex); $('#gp-error').hidden = false; }
    $('#gp-cuerpo').classList.remove('cargando');
  }

  function pinta({ L: L0, pedidosDel }, { L: A0 }, d, h) {
    const L = canalSel ? L0.filter(x => x.canal === canalSel) : L0, A = canalSel ? A0.filter(x => x.canal === canalSel) : A0;
    if (!L.length) { $('#gp-cuerpo').innerHTML = '<div class="panel"><p class="nota">No hay ventas con detalle de productos en este periodo.</p></div>'; return; }
    const S = suma(L), SA = suma(A);
    const envases = canalSel === 'local' ? 0 : pedidosDel * ENVASE_PEDIDO;
    const dias = Math.round((h - d) / 86400000);
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const dFc = SA.base ? S.fc - SA.fc : null;
    let html = `<div class="pks">
      ${k('pk-hero', 'Gasto en producto', eur0(S.gasto), `${eur0(S.gasto / dias * 30)} al mes a este ritmo${S.est ? ` · ${eur0(S.est)} estimado al ${PCT} %` : ''}`)}
      ${k(S.fc > 33 ? 'an-ojo' : '', 'Food cost', p1(S.fc) + ' %', `de lo vendido sin IVA · objetivo ${OBJ} %${dFc != null ? (Math.abs(dFc) < 0.05 ? ' · igual que el periodo anterior' : ` · ${dFc > 0 ? '▲ +' : '▼ −'}${p1(Math.abs(dFc))} pt frente al periodo anterior`) : ''}`)}
      ${k('', 'Con escandallo', Math.round(S.cob) + ' %', `de las ventas tiene coste real · food cost real ${p1(S.fcReal)} %`)}
      ${k('', 'Envases de delivery', envases ? eur0(envases) : '—', envases ? `${pedidosDel} pedidos × ${euros(ENVASE_PEDIDO)} (bolsa, envase, tarrina, servilleta)` : 'Sólo cuenta en Uber y Glovo')}</div>`;
    // ── Por familia: % del gasto frente a % de las ventas
    const F = {}; L.forEach(x => { const c = x.sd ? 'Uber y Glovo sin detalle' : (x.fi && x.fi.cat) || 'Sin escandallo'; const o = F[c] = F[c] || { base: 0, gasto: 0, real: true }; const b = x.imp / 1.1; o.base += b;
      if (x.fi && x.fi.coste != null) o.gasto += x.uds * x.fi.coste; else { o.gasto += estDe(x, b); o.real = false; } });
    const fam = Object.entries(F).sort((a, b) => b[1].gasto - a[1].gasto);
    const htmlFam = `<div class="pn-fila"><div class="panel"><div class="panel-cab"><h2>¿A dónde va el gasto?</h2><span class="nota">Por familia · barra oscura: parte del gasto · clara: parte de las ventas</span></div>
      <div class="gp-fams">${fam.map(([c, o]) => { const g = pc(o.gasto, S.gasto), v = pc(o.base, S.base), fc = pc(o.gasto, o.base);
        return `<div class="gp-fam"><span>${esc(c)}${o.real ? '' : ' <i class="tag gris">estimado</i>'}</span><div class="gp-dos"><i style="width:${g}%"></i><u style="width:${v}%"></u></div>
          <b>${eur0(o.gasto)}</b><em class="${fc > 35 ? 'txt-mal' : fc > OBJ + 2 ? 'txt-ojo' : 'txt-bien'}">FC ${p1(fc)} %</em></div>`; }).join('')}</div>
      <p class="nota">Si la barra oscura es más larga que la clara, esa familia se lleva más gasto del que aporta en ventas.</p></div>`;
    // ── Por canal y por local
    const porCanal = ['local', 'uber', 'glovo'].map(c => [c, suma(L0.filter(x => x.canal === c))]).filter(([, s]) => s.base);
    const porLocal = ids().map(id => [id, suma(L.filter(x => x.local === id))]).filter(([, s]) => s.base);
    const htmlCanal = `<div class="panel"><h2>Food cost por canal${porLocal.length > 1 ? ' y local' : ''}</h2><div class="gp-canales">
      ${porCanal.map(([c, s]) => `<button type="button" class="gp-canal ${canalSel === c ? 'activa' : ''}" data-gpcanal="${c}"><small>${c === 'local' ? 'Sala y web' : c === 'uber' ? 'Uber Eats' : 'Glovo'}</small><b>${p1(s.fc)} %</b><span>${eur0(s.gasto)} de ${eur0(s.base)}</span></button>`).join('')}
      ${canalSel ? '<button type="button" class="b b-mini" data-gpcanal="">Ver todos</button>' : ''}</div>
      ${porLocal.length > 1 ? `<div class="gp-locales">${porLocal.map(([id, s]) => `<div><span>${esc(nombreLocal(id))}</span><i class="sl-barra"><u style="width:${Math.min(100, s.fc * 2.5)}%;background:${s.fc > 33 ? 'var(--mal)' : s.fc > OBJ ? 'var(--oro)' : 'var(--nopal)'}"></u></i><b>${p1(s.fc)} %</b></div>`).join('')}</div>` : ''}
      <p class="nota">En delivery el precio es más alto, así que el food cost baja; pero ahí se paga además la comisión y los envases.${RC ? " " + esc(window.OP.textoRecargo(RC)) + "; lo que no tiene escandallo se estima sobre el precio de sala." : ""} Pulsa un canal para ver sólo ese.</p></div></div>`;
    // ── Productos que más gastan
    const P = {}; L.filter(x => !x.sd).forEach(x => { const key = x.fi ? 'id:' + x.fi.nombre : norm(x.nombre); const o = P[key] = P[key] || { nombre: x.fi ? x.fi.nombre : x.nombre, fi: x.fi, uds: 0, imp: 0, gasto: 0 }; o.uds += x.uds; o.imp += x.imp;
      o.gasto += x.fi && x.fi.coste != null ? x.uds * x.fi.coste : x.imp / 1.1 * PCT / 100; });
    const prods = Object.values(P).map(o => ({ ...o, base: o.imp / 1.1, pvp: o.imp / o.uds, real: !!(o.fi && o.fi.coste != null) })).map(o => ({ ...o, fc: pc(o.gasto, o.base), mg: (o.base - o.gasto) / o.uds }));
    const top = prods.slice().sort((a, b) => b.gasto - a.gasto).slice(0, 15);
    const htmlTop = `<div class="panel"><div class="panel-cab"><h2>Los productos que más gastan</h2><span class="nota">${dias} días · ${prods.length} productos vendidos</span></div><div class="tabla-wrap"><table class="tabla">
      <thead><tr><th>Producto</th><th class="num">Unidades</th><th class="num">PVP medio</th><th class="num">Coste/ud</th><th class="num">Gasto</th><th class="num">% del gasto</th><th class="num">Food cost</th><th class="num">Margen/ud</th></tr></thead><tbody>
      ${top.map(o => `<tr><td><b>${esc(o.nombre)}</b>${o.real ? '' : ' <span class="tag gris">estimado</span>'}<small>${esc((o.fi && o.fi.cat) || '')}</small></td><td class="num">${Math.round(o.uds)}</td><td class="num">${euros(Math.round(o.pvp))}</td>
        <td class="num">${o.real ? euros(o.fi.coste) : '—'}</td><td class="num"><b>${eur0(o.gasto)}</b></td><td class="num">${p1(pc(o.gasto, S.gasto))} %</td>
        <td class="num"><span class="tag ${o.fc > 35 ? 'rojo' : o.fc > OBJ + 2 ? 'oro' : 'verde'}">${p1(o.fc)} %</span></td><td class="num">${euros(Math.round(o.mg))}</td></tr>`).join('')}</tbody></table></div></div>`;
    // ── Mismo producto, distinto coste según el local
    const dif = [];
    if (ids().length > 1) { const G = {}; L.filter(x => x.fi && x.fi.coste != null).forEach(x => { const m = FICHAS[x.local] && FICHAS[x.local].get(norm(x.fi.nombre)); if (!m || m.coste == null) return;
        const g = G[norm(x.fi.nombre)] = G[norm(x.fi.nombre)] || { nombre: x.fi.nombre, locs: {} }; const o = g.locs[x.local] = g.locs[x.local] || { coste: m.coste, uds: 0 }; o.uds += x.uds; });
      Object.values(G).forEach(g => { const ls = Object.entries(g.locs); if (ls.length < 2) return; const min = Math.min(...ls.map(([, o]) => o.coste)); const ahorro = ls.reduce((s, [, o]) => s + (o.coste - min) * o.uds, 0);
        if (ahorro > 100) dif.push({ ...g, min, ahorro, barato: ls.find(([, o]) => o.coste === min)[0] }); });
      dif.sort((a, b) => b.ahorro - a.ahorro); }
    // ── Recomendaciones
    const R = [];
    const caros = prods.filter(o => o.real && o.fc > 33 && o.uds >= 5).sort((a, b) => (b.gasto - b.base * OBJ / 100) - (a.gasto - a.base * OBJ / 100)).slice(0, 4);
    if (caros.length) R.push(['mal', 'Productos con food cost alto', `${caros.map(o => { const obj = Math.ceil(o.fi.coste / (OBJ / 100) * 1.1 / 10) * 10; return `<b>${esc(o.nombre)}</b> (${p1(o.fc)} %, hoy ${euros(Math.round(o.pvp))}: al ${OBJ} % iría a ${euros(obj)})`; }).join('; ')}. Si no quieres subir tanto, revisa el gramaje de la proteína o acompáñalo en combo con algo de margen alto (bebida, nachos).`]);
    const famMal = fam.filter(([c, o]) => o.real && pc(o.gasto, S.gasto) - pc(o.base, S.base) > 4);
    if (famMal.length) R.push(['ojo', 'Familias que pesan más de lo que venden', famMal.map(([c, o]) => `<b>${esc(c)}</b>: ${p1(pc(o.gasto, S.gasto))} % del gasto con ${p1(pc(o.base, S.base))} % de las ventas`).join('; ') + '. Es donde un 5 % de ahorro en compra o ración se nota más.']);
    if (dif.length) R.push(['idea', 'Mismo producto, más caro en un local', `${dif.slice(0, 4).map(g => `<b>${esc(g.nombre)}</b>: en ${esc(nombreLocal(g.barato))} cuesta ${euros(g.min)}; comprándolo igual en todos se ahorrarían ${eur0(g.ahorro)} en estos ${dias} días`).join('; ')}. Pide el mismo precio al proveedor más caro o compra todo al más barato.`]);
    const sinCoste = prods.filter(o => !o.real).sort((a, b) => b.base - a.base);
    if (S.cob < 90 && sinCoste.length) R.push(['ojo', `Un ${Math.round(100 - S.cob)} % de lo vendido no tiene escandallo`, `Lo más vendido sin coste: ${sinCoste.slice(0, 6).map(o => `<b>${esc(o.nombre)}</b> (${eur0(o.base)})`).join(', ')}. Su gasto está estimado al ${PCT} %: con el coste real el número será fiable. Se ponen en <a href="#escandallos">Escandallos</a>.`]);
    if (envases > S.gasto * 0.04) R.push(['idea', 'Los envases también son gasto', `${eur0(envases)} en estos ${dias} días (${p1(pc(envases, S.gasto))} % del gasto en producto). Compra por volumen para los 4 locales, servilleta y tarrina sólo bajo petición, y una bolsa más pequeña para pedidos de 1 producto.`]);
    const bebidas = prods.filter(o => /bebida/i.test((o.fi && o.fi.cat) || '')); const platos = prods.filter(o => /burrito|taco|bowl|quesadilla|combo|nude/i.test((o.fi && o.fi.cat) || ''));
    const ub = bebidas.reduce((s, o) => s + o.uds, 0), up = platos.reduce((s, o) => s + o.uds, 0);
    if (up && pc(ub, up) < 60) R.push(['idea', 'Vender más bebida baja el food cost', `Sólo ${Math.round(pc(ub, up))} bebidas por cada 100 platos. La bebida deja un 75–85 % de margen: 10 bebidas más por cada 100 platos bajan el food cost medio casi un punto. «¿Y de beber?» siempre y combo con bebida.`]);
    if (S.fc <= OBJ + 1 && !caros.length) R.push(['bien', 'Food cost en buen nivel', S.fc < 26 ? `${p1(S.fc)} % está por debajo de la referencia (28–32 %): muy bien, pero confirma que los escandallos incluyen salsas, guarniciones y envase, porque un food cost tan bajo a veces es un coste incompleto.` : `Con ${p1(S.fc)} % estás en la franja sana (28–32 %). Mantén el control de raciones y revisa precios de proveedor cada trimestre.`]);
    R.push(['idea', 'Hábitos que bajan el gasto sin subir precios', 'Pesar la proteína en cada burrito (2–3 puntos de food cost suelen irse en raciones generosas), apuntar la merma y la comida del personal, pedir 2–3 presupuestos al año para bebida y envases, y revisar el escandallo cuando sube un proveedor (Coca-Cola en Keico +8,4 % y Aquarius +7,9 % en noviembre).']);
    // ── Dónde comprar más barato (proveedores alternativos de la hoja de costes)
    const al = []; ALT.forEach(([re, loc, act, mej, donde]) => { let uds = 0, nombre = '';
      L.forEach(x => { const n = norm(x.fi ? x.fi.nombre : x.nombre).replace(/^(lata|tercio|botellin) /, ''); const vale = loc === '*' || (loc === 'keico' ? x.local !== 'sevilla-este' : x.local === loc);
        if (vale && re.test(n)) { uds += x.uds; nombre = nombre || (x.fi ? x.fi.nombre : x.nombre); } });
      if (uds) al.push({ nombre, loc, act, mej, donde, uds, ahorro: (act - mej) * uds }); });
    al.sort((a, b) => b.ahorro - a.ahorro);
    if (al.length) { const tot = al.reduce((s, a) => s + a.ahorro, 0);
      R.push(['idea', 'Comprar más barato lo mismo', `Con los precios que hemos encontrado se ahorrarían unos <b>${eur0(tot)}</b> en estos ${dias} días (${eur0(tot / dias * 30)} al mes). El mayor: ${esc(al[0].nombre)} en ${esc(al[0].donde)}.`]);
    }
    // ── Dónde se escapa y qué pasa si se ajusta ──
    const esc3 = prods.filter(o => o.real && o.uds >= 3).map(o => ({ ...o, de: o.gasto - o.base * OBJ / 100 })).filter(o => o.de > 0).sort((x, y) => y.de - x.de), deT = esc3.reduce((s, o) => s + o.de, 0) / dias * 30;
    SIMG = { top: prods.slice().sort((x, y) => y.gasto - x.gasto).slice(0, 5), gasto: S.gasto, base: S.base, dias }; const Cv = window.OP.claves;
    html += `<div class="cv-fila"><div class="panel"><h2>Cómo va semana a semana</h2><div id="gp-sem"><div class="cv-carga"></div></div></div>
      <div class="panel"><h2>Por dónde se escapa</h2><p class="nota">${esc3.length ? `<b class="gp-fuga">${eur0(deT)} al mes</b> por encima de un food cost del ${OBJ} %` : `Ningún producto con escandallo pasa del ${OBJ} %. Bien.`}</p>${esc3.length && Cv ? Cv.V.linea(esc3.slice(0, 6).map(o => ({ n: o.nombre, v: o.de / dias * 30, c: o.fc > 35 ? 'var(--mal)' : 'var(--oro)', s: `Food cost ${p1(o.fc)} %, ${Math.round(o.uds)} vendidos` })), v => eur0(v)) : ''}</div></div>
      <div class="panel rt-sim"><div class="panel-cab"><h2>¿Y si ajusto los 5 que más gastan?</h2><span class="nota">${SIMG.top.map(o => esc(o.nombre)).join(', ')}</span></div>
        <div class="rt-sim-ctrl"><label>Ahorro en ración o compra <b id="gp-s1v"></b><input type="range" min="0" max="15" step="1" value="${SG.ahorro}" data-gpsim="ahorro"></label><label>Subir el precio <b id="gp-s2v"></b><input type="range" min="0" max="100" step="10" value="${SG.sube}" data-gpsim="sube"></label></div><div class="rt-sim-res" id="gp-sim-res"></div></div>`;
    html += htmlFam + htmlCanal;
    html += `<div class="panel"><h2>Recomendaciones</h2><div class="rt-recos">${R.map(([n, t, x]) => `<div class="rt-reco ${n}"><b>${t}</b><p>${x}</p></div>`).join('')}</div>
      <p class="nota">Más: <a href="#rentabilidad">Rentabilidad → Subidas de precio</a> (cómo han ido las de este año) y <a href="#marketing">Marketing → Productos</a> (qué promocionar según margen).</p></div>`;
    html += htmlTop;
    html += al.length ? `<div class="panel"><div class="panel-cab"><h2>Dónde comprar más barato</h2><span class="nota">Precios sin IVA por unidad · hoja de costes 14/12</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Producto</th><th>Locales</th><th class="num">Hoy</th><th class="num">Mejor precio</th><th>Dónde</th><th class="num">Vendidas</th><th class="num">Ahorro en ${dias} días</th></tr></thead><tbody>
      ${al.map(a => `<tr><td><b>${esc(a.nombre)}</b></td><td>${a.loc === 'keico' ? 'Los que compran a Keico' : a.loc === '*' ? 'Todos' : esc(nombreLocal(a.loc))}</td><td class="num">${euros(Math.round(a.act))}</td><td class="num txt-bien">${euros(Math.round(a.mej))}</td><td>${esc(a.donde)}</td><td class="num">${Math.round(a.uds)}</td><td class="num"><b>${eur0(a.ahorro)}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="nota">Ya están en buen precio: agua Vidaqua (Keico), Cruzcampo lata (Keico), tercio Cruzcampo Especial (Hispalense) y los envases (Nerón y Murex).</p></div>` : '';
    if (dif.length) html += `<div class="panel"><h2>Mismo producto, distinto coste</h2><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Producto</th>${ids().map(id => `<th class="num">${esc(nombreLocal(id))}</th>`).join('')}<th class="num">Ahorro posible</th></tr></thead><tbody>
      ${dif.slice(0, 12).map(g => `<tr><td><b>${esc(g.nombre)}</b></td>${ids().map(id => { const o = g.locs[id]; return `<td class="num">${o ? `<span class="${o.coste === g.min ? 'txt-bien' : ''}">${euros(o.coste)}</span>` : '—'}</td>`; }).join('')}<td class="num"><b>${eur0(g.ahorro)}</b></td></tr>`).join('')}</tbody></table></div></div>`;
    $('#gp-cuerpo').innerHTML = html + '<div id="gp-claves" class="cv-bloque"></div>';
    simula(); semanas();
    if (Cv) { Cv.locales(LOCALES); Cv.pinta($('#gp-claves'), ids(), 28, D => { const T = Cv.tiras(Cv.hallazgos(D), 'gasto', 3), R = Cv.consejos(Cv.deSec(Cv.decisiones(D), 'gasto', 3), 'Carta y raciones, con un estudio detrás'); return T || R ? `<div class="cv-cab"><div><h2>Lo que enseñan las ventas</h2><p class="nota">${Cv.pie(D)}</p></div></div>${T}${R}` : ''; }); }
  }
  let SIMG = null; const SG = { ahorro: 5, sube: 30 };
  function simula() {
    const G = SIMG; if (!G || !$('#gp-sim-res')) return; $('#gp-s1v').textContent = `−${SG.ahorro} %`; $('#gp-s2v').textContent = `+${euros(SG.sube)}`;
    const mes = 30 / G.dias, uds = G.top.reduce((s, o) => s + o.uds, 0), a = G.top.reduce((s, o) => s + o.gasto, 0) * SG.ahorro / 100, b = uds * SG.sube / 1.1, fc = pc(G.gasto - a, G.base + b);
    $('#gp-sim-res').innerHTML = `<div><small>Menos gasto</small><b>${eur0(a * mes)}</b><span>al mes</span></div><div><small>Más venta sin IVA</small><b>${eur0(b * mes)}</b><span>al mes, si se vende igual</span></div><div><small>Food cost</small><b>${p1(fc)} %</b><span>ahora ${p1(pc(G.gasto, G.base))} %</span></div><div class="rt-sim-d"><small>Ganas</small><b class="txt-bien">+${eur0((a + b) * mes)}</b><span>al mes · ${eur0((a + b) * mes * 12)} al año</span></div>`;
  }
  // Ocho semanas cerradas: gasto (barras) y food cost (línea aparte, con su propia escala)
  let vSem = 0;
  async function semanas() {
    const v = ++vSem, h = new Date(); h.setHours(0, 0, 0, 0); h.setDate(h.getDate() - ((h.getDay() + 6) % 7)); const W = Array.from({ length: 8 }, (_, i) => { const a = new Date(h); a.setDate(a.getDate() - 7 * (8 - i)); const b = new Date(a); b.setDate(b.getDate() + 7); return [a, b]; });
    try {
      const R = await Promise.all(W.map(([a, b]) => lineas(a, b))); const el = $('#gp-sem'); if (v !== vSem || !el) return;
      const D = R.map(({ L }, i) => ({ a: W[i][0], ...suma(canalSel ? L.filter(x => x.canal === canalSel) : L) })), con = D.filter(x => x.base); if (con.length < 2) { el.innerHTML = '<p class="nota">Faltan semanas con ventas para dibujar la tendencia.</p>'; return; }
      const et = x => x.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }), fs = con.map(x => x.fc), lo = Math.min(OBJ, ...fs) - 1, hi = Math.max(OBJ, ...fs) + 1, Y = x => 100 - pc(x - lo, hi - lo), n = D.length, u = con[con.length - 1], p = con[con.length - 2];
      const pts = D.map((x, i) => x.base ? [(i + .5) * 100 / n, Y(x.fc), x] : null).filter(Boolean);
      el.innerHTML = `<p class="nota">La última semana cerrada: ${eur0(u.gasto)} de gasto y ${p1(u.fc)} % de food cost (${u.fc >= p.fc ? '+' : '−'}${p1(Math.abs(u.fc - p.fc))} puntos)</p>
        <small class="gp-eje">Food cost · la raya es el objetivo, ${OBJ} %</small><div class="gp-fc"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${Y(OBJ)}H100" class="obj"/><path d="${pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')}" class="lin"/></svg>${pts.map(([x, y, o]) => `<i class="${o.fc > OBJ ? 'mal' : ''}" style="left:${x}%;top:${y}%" data-tt="Semana del ${et(o.a)}: ${p1(o.fc)} %"></i>`).join('')}</div>
        <small class="gp-eje">Gasto por semana</small><div class="gp-gs">${window.OP.claves ? window.OP.claves.V.barras(D.map(x => x.gasto), D.map(x => x.a.getDate() + '/' + (x.a.getMonth() + 1)), n - 1, (g, i) => `Semana del ${et(D[i].a)}: ${eur0(g)} de ${eur0(D[i].base)} vendidos sin IVA`) : ''}</div>`;
    } catch (e) { console.error(e); const el = $('#gp-sem'); if (el && v === vSem) el.innerHTML = '<p class="nota">No se ha podido cargar la tendencia. Vuelve a entrar en la sección para reintentarlo.</p>'; }
  }
  document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.gpsim; if (k) { SG[k] = +e.target.value; simula(); } });

  document.addEventListener('click', e => {
    const p = e.target.closest && e.target.closest('[data-gpper]'); if (p) { periodo = p.dataset.gpper; cargar(); return; }
    const c = e.target.closest && e.target.closest('[data-gpcanal]'); if (c) { canalSel = c.dataset.gpcanal; cargar(); }
  });
  window.ADMIN = window.ADMIN || {};
  window.ADMIN.gasto = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
