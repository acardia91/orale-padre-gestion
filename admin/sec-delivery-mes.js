/* ÓRALE PADRE · admin · Delivery → «Uber y Glovo, mes a mes» + «A qué hora entran los pedidos»
   Lee delivery_mensual (lo que las plataformas sólo dan por mes: embudo, clientes nuevos/recurrentes,
   anuncios y su retorno, promociones, errores, reseñas, ranking de productos). Importes en EUROS.
   Lo pinta sec-delivery.js llamando a OP.deliveryMes.pinta(filasDelPeriodo, local, ajustes). */
(function () {
  'use strict';
  const { api } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LOCS = { 'san-luis': 'San Luis', remedios: 'Los Remedios', 'sevilla-este': 'Sevilla Este', tomares: 'Tomares' };
  const C = { uber: 'var(--uber)', glovo: 'var(--glovo)' };
  const N = { uber: 'Uber Eats', glovo: 'Glovo' };
  const e0 = v => v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('es-ES') + ' €';
  const e2 = v => v == null || isNaN(v) ? '—' : (+v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const pc = (v, d = 0) => v == null || isNaN(v) ? '—' : (+v).toLocaleString('es-ES', { maximumFractionDigits: d }) + ' %';
  const n0 = v => v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('es-ES');
  const plat = p => `<span class="plat" style="--c:${C[p]}">${N[p]}</span>`;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nomMes = m => MESES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  let filas = [], mesSel = null, cargado = false;

  async function cargar() {
    if (cargado) return; cargado = true;
    const h = new Date(), d = new Date(h.getFullYear(), h.getMonth() - 5, 1);
    const f = x => x.toLocaleDateString('sv-SE');
    try { filas = await api.deliveryMensual(f(d), f(h)); } catch (e) { filas = []; console.warn(e); }
    const meses = [...new Set(filas.map(r => r.mes))].sort();
    mesSel = meses[meses.length - 1] || null;
  }

  // Margen de contribución por cada € vendido (con IVA) tras comisión, producto y envase → ROAS mínimo para no perder.
  function roasMinimo(aj, p, ticket) {
    const a = (aj && aj[p]) || { comision_pct: 30, envase_eur: 0.5 };
    const food = ((aj && aj.coste_pct_sin_detalle) || 30) / 100;
    const m = (1 - food) / 1.1 - a.comision_pct / 100 - (a.envase_eur || 0) / Math.max(10, ticket || 26);
    return m > 0 ? { m, roas: 1 / m } : { m, roas: null };
  }

  function datosMes(mes, local) {
    const del = (p, l) => (filas.find(r => r.mes === mes && r.plataforma === p && r.local === l) || {}).datos || null;
    const locs = local ? [local] : Object.keys(LOCS);
    const out = {};
    ['uber', 'glovo'].forEach(p => {
      const ls = locs.map(l => ({ l, d: del(p, l) })).filter(x => x.d);
      const g = del(p, 'general') || {};
      if (!ls.length && !Object.keys(g).length) return;
      const s = k => ls.reduce((a, x) => a + (+x.d[k] || 0), 0);
      const o = { locales: ls, general: g, ventas: s('ventas') || (local ? null : g.ventas), pedidos: s('pedidos') || (local ? null : g.pedidos) };
      o.ticket = o.pedidos ? o.ventas / o.pedidos : null;
      if (p === 'uber') {
        o.neto = s('neto') || null; o.tasas = s('tasas') || null; o.marketing = s('marketing') || null;
        o.pctNeto = o.neto && o.ventas ? o.neto * 100 / o.ventas : null;
        const cl = ls.map(x => x.d.clientes_30d).filter(Boolean);
        const nu = cl.reduce((a, c) => a + (c.nuevos || 0), 0), tot = cl.reduce((a, c) => a + (c.total || 0), 0);
        o.pctNuevos = tot ? nu * 100 / tot : null; o.recurrentes = tot - nu; o.nuevos = nu;
        o.errores = !local && g.operaciones ? g.operaciones.errores : ls.reduce((a, x) => a + ((x.d.errores || {}).pedidos || 0), 0);
        o.pctErrores = o.pedidos ? o.errores * 100 / o.pedidos : null;
        o.embudo = local ? null : g.embudo ? [['Vieron el local', g.embudo.vistas_negocio], ['Abrieron la carta', g.embudo.vistas_menu], ['Añadieron al carrito', g.embudo.carrito], ['Pidieron', g.embudo.pedidos]] : null;
        o.valoracion = g.opiniones && !local ? String(g.opiniones.valoracion).replace('.', ',') + ' ★' : null;
        o.adsCoste = 0; o.adsVentas = 0; o.roas = null;
      } else {
        const a = ls.map(x => x.d.anuncios).filter(Boolean);
        o.adsCoste = a.reduce((s, x) => s + (x.coste || 0), 0); o.adsVentas = a.reduce((s, x) => s + (x.ventas || 0), 0);
        o.adsPedidos = a.reduce((s, x) => s + (x.pedidos || 0), 0);
        o.roas = o.adsCoste ? o.adsVentas / o.adsCoste : null;
        const cl = ls.map(x => x.d.clientes).filter(Boolean);
        o.nuevos = cl.reduce((s, c) => s + (c.nuevos || 0), 0); o.recurrentes = cl.reduce((s, c) => s + (c.recurrentes || 0), 0);
        o.pctNuevos = o.nuevos + o.recurrentes ? o.nuevos * 100 / (o.nuevos + o.recurrentes) : null;
        const em = ls.map(x => x.d.embudo).filter(Boolean); const se = k => em.reduce((s, x) => s + (x[k] || 0), 0);
        o.embudo = em.length ? [['Vieron el local', se('impresiones')], ['Abrieron la carta', se('vistas_menu')], ['Añadieron al carrito', se('carrito')], ['Pidieron', se('pedidos')]] : null;
        const rec = ls.map(x => (x.d.operaciones || {}).reclamaciones_pct).filter(v => v != null);
        o.pctErrores = rec.length ? ls.reduce((s, x) => s + ((x.d.operaciones || {}).reclamaciones_pct || 0) * (x.d.pedidos || 0), 0) / Math.max(1, o.pedidos) : null;
        const rs = ls.map(x => x.d.resenas).filter(Boolean); const nr = rs.reduce((s, r) => s + r.n, 0);
        o.valoracion = nr ? Math.round(rs.reduce((s, r) => s + r.valoracion_pct * r.n, 0) / nr) + ' %' : null;
        o.pctNeto = null;
      }
      out[p] = o;
    });
    return out;
  }

  function comparativa(D, aj) {
    const u = D.uber || {}, g = D.glovo || {};
    const mejor = (a, b, alto = true) => a == null || b == null ? ['', ''] : (alto ? a > b : a < b) ? ['gana', ''] : a === b ? ['', ''] : ['', 'gana'];
    const filasT = [
      ['Ventas', e0(u.ventas), e0(g.ventas), mejor(u.ventas, g.ventas)],
      ['Pedidos', n0(u.pedidos), n0(g.pedidos), mejor(u.pedidos, g.pedidos)],
      ['Ticket medio', e2(u.ticket), e2(g.ticket), mejor(u.ticket, g.ticket)],
      ['Os queda (neto)', u.pctNeto != null ? `${e0(u.neto)} · ${pc(u.pctNeto)}` : '—', '<small>Glovo cobra la comisión aparte, en factura</small>', ['', '']],
      ['Anuncios: gasto · retorno', u.adsCoste ? `${e0(u.adsCoste)} · ${u.roas.toFixed(1)}x` : '<span class="tag gris">sin anuncios</span>',
        g.adsCoste ? `${e0(g.adsCoste)} · <b>${g.roas.toFixed(2).replace('.', ',')}x</b>` : '—', ['', '']],
      ['Clientes nuevos', pc(u.pctNuevos), pc(g.pctNuevos), ['', '']],
      ['Conversión carta → pedido', u.embudo ? pc(u.embudo[3][1] * 100 / u.embudo[1][1], 1) : '—', g.embudo ? pc(g.embudo[3][1] * 100 / g.embudo[1][1], 1) : '—',
        u.embudo && g.embudo ? mejor(u.embudo[3][1] / u.embudo[1][1], g.embudo[3][1] / g.embudo[1][1]) : ['', '']],
      ['Pedidos con errores / reclamaciones', pc(u.pctErrores, 2), pc(g.pctErrores, 2), mejor(u.pctErrores, g.pctErrores, false)],
      ['Valoración', u.valoracion || '—', g.valoracion || '—', ['', '']],
    ];
    return `<table class="tabla dm-cmp"><thead><tr><th></th><th>${plat('uber')}</th><th>${plat('glovo')}</th></tr></thead><tbody>` +
      filasT.map(([t, a, b, m]) => `<tr><td>${t}</td><td class="num ${m[0]}">${a}</td><td class="num ${m[1]}">${b}</td></tr>`).join('') + '</tbody></table>';
  }

  function embudo(p, pasos) {
    if (!pasos) return `<div class="dm-emb"><header>${plat(p)}</header><p class="nota">Sin embudo para este filtro (Uber sólo lo da para todos los locales juntos).</p></div>`;
    const max = Math.max(1, pasos[0][1]);
    return `<div class="dm-emb" style="--c:${C[p]}"><header>${plat(p)}</header>` + pasos.map(([t, v], i) => {
      const conv = i ? v * 100 / Math.max(1, pasos[i - 1][1]) : null;
      return `<div class="dm-paso"><span>${t}</span><div class="dm-bar"><i style="width:${Math.max(2, v * 100 / max)}%"></i></div><b>${n0(v)}</b>${conv != null ? `<small class="${conv < 15 ? 'malo' : ''}">${pc(conv, 1)}</small>` : '<small></small>'}</div>`;
    }).join('') + '</div>';
  }

  function anuncios(D, aj, mes) {
    const g = D.glovo; if (!g || !g.locales.length) return '<p class="nota">Sin datos de anuncios este mes.</p>';
    const ls = g.locales.filter(x => x.d.anuncios && x.d.anuncios.coste);
    if (!ls.length) return '<p class="nota">Glovo: sin gasto en anuncios este mes.</p>';
    const bm = roasMinimo(aj, 'glovo', g.ticket);
    const max = Math.max(...ls.map(x => x.d.anuncios.roas), bm.roas || 0, 4);
    const filasA = ls.sort((a, b) => b.d.anuncios.roas - a.d.anuncios.roas).map(x => {
      const a = x.d.anuncios; const pierde = bm.roas && a.roas < bm.roas;
      const res = bm.m > 0 ? a.ventas * bm.m - a.coste : null;
      return `<div class="dm-roas"><span><b>${LOCS[x.l]}</b><small>${e0(a.coste)} gastados → ${e0(a.ventas)} en ${a.pedidos} pedidos</small></span>
        <div class="dm-bar"><i style="width:${a.roas * 100 / max}%;background:${pierde ? 'var(--mal)' : 'var(--glovo)'}"></i>${bm.roas ? `<em style="left:${bm.roas * 100 / max}%" title="Mínimo para no perder"></em>` : ''}</div>
        <b>${a.roas.toFixed(2).replace('.', ',')}x</b><span class="tag ${pierde ? 'rojo' : 'verde'}">${pierde ? 'pierde ' : 'gana '}${res == null ? '' : e0(Math.abs(res))}</span></div>`;
    }).join('');
    const tot = g.adsVentas * bm.m - g.adsCoste;
    return `${filasA}<p class="nota">La raya negra es el <b>retorno mínimo para no perder dinero</b>: ${bm.roas ? bm.roas.toFixed(1).replace('.', ',') + 'x' : '—'}. Sale de lo que os queda de cada euro vendido tras comisión (${(aj.glovo || {}).comision_pct || 30} %), producto (${aj.coste_pct_sin_detalle || 30} %) y envase: ${bm.m > 0 ? Math.round(bm.m * 100) + ' céntimos' : '—'}.
      En ${nomMes(mes)} los anuncios de Glovo ${tot >= 0 ? 'dejaron' : 'costaron'} unos <b>${e0(Math.abs(tot))}</b> ${tot >= 0 ? 'de margen' : 'más de lo que dejaron'} (sin contar que parte de esos pedidos habrían llegado igual, ni lo que valen los clientes nuevos que repiten).</p>`;
  }

  function clientes(D) {
    const filasC = [];
    ['uber', 'glovo'].forEach(p => { const o = D[p]; if (!o) return; o.locales.forEach(x => {
      const c = p === 'uber' ? x.d.clientes_30d : x.d.clientes; if (!c) return;
      const nu = c.nuevos || 0, re = p === 'uber' ? (c.ocasionales || 0) + (c.frecuentes || 0) : c.recurrentes || 0;
      filasC.push({ p, l: x.l, nu, re, t: nu + re });
    }); });
    if (!filasC.length) return '<p class="nota">Sin datos de clientes.</p>';
    return filasC.sort((a, b) => a.l.localeCompare(b.l) || a.p.localeCompare(b.p)).map(f => `<div class="dm-cli"><span><b>${LOCS[f.l]}</b> ${plat(f.p)}</span>
      <div class="dm-stack"><i class="nu" style="width:${f.nu * 100 / f.t}%" title="Nuevos: ${f.nu}"></i><i class="re" style="width:${f.re * 100 / f.t}%" title="Repiten: ${f.re}"></i></div>
      <small>${Math.round(f.nu * 100 / f.t)} % nuevos · ${f.re} repiten</small>${f.re * 100 / f.t < 30 ? '<span class="tag rojo">poca repetición</span>' : f.re * 100 / f.t > 55 ? '<span class="tag verde">fieles</span>' : ''}</div>`).join('') +
      '<p class="ley-mini"><i style="background:var(--burdeos)"></i> Nuevos <i style="background:var(--burdeos-m)"></i> Repiten</p><p class="nota">Uber: últimos 30 días (ocasionales + frecuentes = repiten). Glovo: el mes.</p>';
  }

  function operacion(D) {
    const fs = [];
    (D.glovo ? D.glovo.locales : []).forEach(x => { const o = x.d.operaciones || {}, r = x.d.resenas || {};
      fs.push(`<tr><td><b>${LOCS[x.l]}</b></td><td>${plat('glovo')}</td><td class="num">${o.preparacion_min != null ? o.preparacion_min + ' min' : '—'}</td>
        <td class="num">${o.comida_lista_a_tiempo_pct != null ? `<span class="tag ${o.comida_lista_a_tiempo_pct < 70 ? 'rojo' : o.comida_lista_a_tiempo_pct >= 85 ? 'verde' : ''}">${pc(o.comida_lista_a_tiempo_pct)}</span>` : '—'}</td>
        <td class="num">${o.tiempo_no_disponible ? `<span class="tag ${parseInt(o.tiempo_no_disponible) >= 6 ? 'rojo' : ''}">${esc(o.tiempo_no_disponible)}</span>` : '—'}</td>
        <td class="num">${o.reclamaciones_pct != null ? `<span class="tag ${o.reclamaciones_pct > 2 ? 'rojo' : o.reclamaciones_pct < 1 ? 'verde' : ''}">${pc(o.reclamaciones_pct, 2)}</span>` : '—'}</td>
        <td class="num">${r.valoracion_pct != null ? `${r.valoracion_pct} % <small>(${r.negativas} malas de ${r.n})</small>` : '—'}</td></tr>`); });
    (D.uber ? D.uber.locales : []).forEach(x => { const er = x.d.errores || {};
      fs.push(`<tr><td><b>${LOCS[x.l]}</b></td><td>${plat('uber')}</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>
        <td class="num">${er.pct != null ? `<span class="tag ${er.pct > 1.5 ? 'rojo' : er.pct < 0.5 ? 'verde' : ''}">${pc(er.pct, 2)}</span> <small>${esc(er.principal || '')}</small>` : '—'}</td><td class="num">—</td></tr>`); });
    const g = (D.uber || {}).general || {}; const op = g.operaciones;
    return (fs.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Local</th><th></th><th class="num">Preparación</th><th class="num">Comida lista a tiempo</th><th class="num">Tienda no disponible</th><th class="num">Errores / reclamaciones</th><th class="num">Reseñas</th></tr></thead><tbody>${fs.join('')}</tbody></table></div>` : '') +
      (op ? `<p class="nota">${plat('uber')} el repartidor esperó de más en <b>${pc(op.pedidos_espera_evitable_pct)}</b> de los pedidos (${esc(op.espera_evitable)} de media evitable). ${op.no_completados} pedidos sin completar (${e0(op.ventas_perdidas)} perdidos, ${op.no_completados_motivo ? op.no_completados_motivo.rechazado + ' rechazados' : ''}). Tienda en línea el ${op.tiempo_en_linea_pct} % del horario. Franja con más problemas: ${esc(op.franja_mas_problemas)}.</p>` : '');
  }

  function productos(D) {
    const g = (D.uber || {}).general; const ps = g && g.productos;
    if (!ps || !ps.length) return '<p class="nota">Sin ranking de productos este mes.</p>';
    const m = new Map(); ps.forEach(x => { const k = x.nombre.replace(/[^\p{L}\p{N} ]/gu, '').replace(/\bNUEVO\b/i, '').trim().toLowerCase();
      const o = m.get(k) || { nombre: x.nombre.replace(/[^\p{L}\p{N}·()+ ’'-]/gu, '').replace(/\s+/g, ' ').trim(), uds: 0, eur: 0 }; o.uds += x.uds; o.eur += x.ventas_eur; m.set(k, o); });
    const top = [...m.values()].sort((a, b) => b.eur - a.eur).slice(0, 12); const max = top[0].eur; const tot = [...m.values()].reduce((a, o) => a + o.eur, 0);
    let ac = 0; const pareto = [...m.values()].sort((a, b) => b.eur - a.eur).findIndex(o => (ac += o.eur) >= tot * 0.8) + 1;
    const malos = (g.articulos_con_problemas || []).filter(x => x.pct >= 5);
    return top.map((o, i) => `<div class="dm-prod"><span>${i + 1}. ${esc(o.nombre)}</span><div class="dm-bar"><i style="width:${o.eur * 100 / max}%"></i></div><b>${e0(o.eur)}</b><small>${o.uds} uds</small></div>`).join('') +
      `<p class="nota">Uber, los 4 locales. <b>${pareto} de ${m.size}</b> productos hacen el 80 % de las ventas (regla de Pareto): son los que nunca pueden fallar ni agotarse.${malos.length ? ` Con más quejas en proporción: ${malos.map(x => `<span class="tag rojo">${esc(x.nombre)} ${pc(x.pct, 0)}</span>`).join(' ')}` : ''}</p>`;
  }

  function promos(D) {
    const g = D.glovo; const fs = [];
    if (g) g.locales.forEach(x => x.d.promo_activa && fs.push(`<li>${plat('glovo')} <b>${LOCS[x.l]}</b>: ${esc(x.d.promo_activa)}</li>`));
    const p6 = g && g.general && g.general.promociones_6_meses;
    const ub = (D.uber || {}).general || {};
    return (fs.length ? `<ul class="dm-lista">${fs.join('')}</ul>` : '') +
      (p6 ? `<p class="nota">Glovo, promociones de los últimos 6 meses: ${e0(p6.coste)} de coste, ${e0(p6.ventas)} en ventas con promo y <b>${p6.clientes_adquiridos} clientes nuevos</b> (${e2(p6.coste / Math.max(1, p6.clientes_adquiridos))} por cliente).</p>` : '') +
      (ub.promos_propuestas ? `<p class="nota">${plat('uber')} sin anuncios. Propone: ${ub.promos_propuestas.map(esc).join(' · ')}.</p>` : '');
  }

  /* ── Mapa de calor: a qué hora entran los pedidos (de los pedidos uno a uno del periodo) ── */
  function horas(fs) {
    const DS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const H = []; for (let h = 12; h <= 23; h++) H.push(h);
    const m = DS.map(() => H.map(() => ({ n: 0, v: 0 }))); let tot = 0, nuevos = 0, conNuevo = 0, arts = 0, eur = [];
    const porPlat = { uber: 0, glovo: 0 };
    fs.forEach(r => { const ps = (r.detalle && Array.isArray(r.detalle.pedidos)) ? r.detalle.pedidos : []; const d = (new Date(r.fecha + 'T12:00').getDay() + 6) % 7;
      ps.forEach(p => { const h = parseInt(String(p.hora || '').slice(0, 2), 10); const hh = h < 12 ? (h <= 2 ? 23 : 12) : h; const i = H.indexOf(hh); if (i < 0) return;
        m[d][i].n++; m[d][i].v += +p.sub || 0; tot++; porPlat[r.plataforma] = (porPlat[r.plataforma] || 0) + 1;
        if (p.nuevo != null) { conNuevo++; if (p.nuevo) nuevos++; }
        arts += (p.items || []).reduce((a, x) => a + (+x.uds || 0), 0); if (p.sub) eur.push(+p.sub); }); });
    if (!tot) return '<p class="nota">El mapa sale con los pedidos uno a uno (de diciembre en adelante). Elige un periodo con días cargados.</p>';
    const max = Math.max(1, ...m.flat().map(c => c.n));
    const fr = H.map((h, i) => ({ h, n: m.reduce((a, f) => a + f[i].n, 0) })); const pico = fr.slice().sort((a, b) => b.n - a.n)[0];
    eur.sort((a, b) => a - b); const med = eur[Math.floor(eur.length / 2)];
    const tramos = [[0, 15], [15, 20], [20, 25], [25, 30], [30, 40], [40, 999]]; const tc = tramos.map(([a, b]) => eur.filter(x => x >= a && x < b).length); const tm = Math.max(1, ...tc);
    return `<div class="dm-heat" style="--cols:${H.length}"><span></span>${H.map(h => `<small>${h}</small>`).join('')}
      ${DS.map((d, i) => `<small>${d}</small>${m[i].map((c, j) => `<i style="--a:${c.n ? 0.12 + 0.88 * c.n / max : 0}" title="${d} ${H[j]}:00 · ${c.n} pedidos · ${e0(c.v)}">${c.n || ''}</i>`).join('')}`).join('')}</div>
      <p class="nota">${tot} pedidos (${porPlat.uber} Uber, ${porPlat.glovo} Glovo). Hora punta: <b>${pico.h}:00–${pico.h + 1}:00</b> (${Math.round(pico.n * 100 / tot)} % de los pedidos). La cocina tiene que estar montada 30 min antes.</p>
      <div class="dm-dos"><div><h3>Cuánto gasta cada pedido</h3>${tramos.map(([a, b], i) => `<div class="dm-paso"><span>${b > 900 ? 'más de ' + a : a + '–' + b} €</span><div class="dm-bar"><i style="width:${tc[i] * 100 / tm}%"></i></div><b>${tc[i]}</b><small>${pc(tc[i] * 100 / eur.length)}</small></div>`).join('')}
        <p class="nota">Mediana ${e2(med)} · ${String(Math.round(arts / tot * 10) / 10).replace('.', ',')} artículos por pedido.</p></div>
        <div><h3>Clientes nuevos en estos pedidos</h3><p class="dm-big">${conNuevo ? pc(nuevos * 100 / conNuevo) : '—'}</p><p class="nota">${nuevos} de ${conNuevo} pedidos con el dato. Un cliente nuevo cuesta de 5 a 7 veces más que hacer volver a uno que ya os conoce: el «vuelve y llévate X» (recompensa por volver a pedir) suele salir más rentable que el anuncio.</p></div></div>`;
  }

  async function pinta(fs, local, aj) {
    const caja = $('#dm-cont'); if (!caja) return;
    try { $('#dm-horas').innerHTML = horas(fs); } catch (e) { console.warn(e); }
    await cargar();
    const meses = [...new Set(filas.map(r => r.mes))].sort();
    $('#dm-meses').innerHTML = meses.map(m => `<button class="b b-mini ${m === mesSel ? 'b-ok' : ''}" type="button" data-dmes="${m}">${nomMes(m)}</button>`).join('');
    $('#dm-meses').querySelectorAll('[data-dmes]').forEach(b => b.onclick = () => { mesSel = b.dataset.dmes; pinta(fs, local, aj); });
    if (!mesSel) { caja.innerHTML = '<p class="nota">Aún no hay datos mensuales de Uber y Glovo. Los carga el agente el día 1 de cada mes (embudo, anuncios, clientes, errores y reseñas).</p>'; return; }
    const D = datosMes(mesSel, local);
    caja.innerHTML = `<div class="dm-grid">
      <section class="panel"><h2>Uber frente a Glovo · ${nomMes(mesSel)}${local ? ' · ' + LOCS[local] : ''}</h2>${comparativa(D, aj)}</section>
      <section class="panel"><h2>Embudo: de verte a pedirte</h2>${embudo('uber', (D.uber || {}).embudo)}${embudo('glovo', (D.glovo || {}).embudo)}
        <p class="nota">El % es cuántos pasan al paso siguiente. Abrir la carta → pedir por debajo del 15 % suele ser fotos, precio o tiempo de entrega; ver el local → abrir la carta bajo, la foto de portada y la posición.</p></section></div>
      <div class="dm-grid">
      <section class="panel"><h2>Anuncios de Glovo: ¿ganan o pierden dinero?</h2>${anuncios(D, aj, mesSel)}</section>
      <section class="panel"><h2>Clientes nuevos y los que repiten</h2>${clientes(D)}</section></div>
      <section class="panel"><h2>Operación del mes por local</h2>${operacion(D)}</section>
      <div class="dm-grid">
      <section class="panel"><h2>Lo que más se vende en Uber</h2>${productos(D)}</section>
      <section class="panel"><h2>Promociones</h2>${promos(D)}</section></div>`;
  }

  window.OP.deliveryMes = { pinta, datosMes: (m, l) => datosMes(m, l), roasMinimo, cargar: async () => { await cargar(); return filas; } };
})();
