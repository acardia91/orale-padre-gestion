/* ÓRALE PADRE · admin · Panel (portada)
   Ventas del periodo (sala + web + delivery), gasto en producto según
   escandallo, margen, cómo se cobra, por local, lo más vendido y el
   resumen diario de delivery. Un local o todo el negocio (LOCAL = '*'). */
(function () {
  'use strict';
  const { api, euros } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
  const pct = (a, b) => b ? Math.round(a * 1000 / b) / 10 : 0;
  const eurK = c => Math.abs(c) >= 1000000 ? (c / 100000).toFixed(1).replace('.', ',') + ' k€' : euros(c);
  const DELIV_LOCALES = { 'san-luis': 'San Luis', remedios: 'Los Remedios', 'sevilla-este': 'Sevilla Este', tomares: 'Tomares' };
  let LOCAL, LOCALES = [], rango = 'ayer', PCT_SIN = 30, iniciado = false;  // Uber/Glovo y Last App llegan al día siguiente: se abre en «Ayer» (Tomares, con TPV propio, en «Hoy» desde las 13 h)
  // Nombre «limpio» para emparejar productos de Uber/Glovo con la carta: sin tildes, sin «Burro», sin lo que va tras «·» o entre paréntesis.
  const clavePr = t => String(t || '').split('·')[0].replace(/\(.*?\)/g, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(burro|burrito) /, '');
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || DELIV_LOCALES[id] || id).replace(/^Órale Padre\s*/, '');

  function calcRango(r) {
    const d = new Date(); d.setHours(0, 0, 0, 0); const h = new Date(d); h.setDate(h.getDate() + 1);
    if (r === 'ayer') { d.setDate(d.getDate() - 1); h.setDate(h.getDate() - 1); }
    if (r === '7') d.setDate(d.getDate() - 6);
    if (r === 'mes') d.setDate(1);
    if (r === 'mesant') { d.setDate(1); d.setMonth(d.getMonth() - 1); h.setTime(new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()); }
    if (r === 'trim') { d.setDate(1); d.setMonth(Math.floor(d.getMonth() / 3) * 3); }   // trimestre natural en curso (oct–dic, ene–mar…)
    if (r === 'pers') { const a = $('#pn-desde').value; if (a && $('#pn-hasta').value < a) $('#pn-hasta').value = a; const b = $('#pn-hasta').value;
      if (a && b && a <= b) { const x = new Date(a + 'T00:00'), y = new Date(b + 'T00:00'); y.setDate(y.getDate() + 1); return [x, y]; }
      d.setDate(d.getDate() - 29); }
    return [d, h];
  }

  // Periodo con el que se compara: el mismo tramo de antes. Un día, con el mismo día de la semana pasada; los meses, con los mismos días.
  function anterior(d, h) {
    const ayerFin = new Date(); ayerFin.setHours(0, 0, 0, 0); const corte = h > new Date() ? new Date() : h;   // lo que ya ha pasado
    const mueve = x => { const y = new Date(x);
      if (rango === 'mes' || rango === 'mesant' || rango === 'trim') { const n = rango === 'trim' ? 3 : 1, dia = y.getDate(); y.setDate(1); y.setMonth(y.getMonth() - n); y.setDate(Math.min(dia, new Date(y.getFullYear(), y.getMonth() + 1, 0).getDate())); }
      else y.setDate(y.getDate() - (rango === 'hoy' || rango === 'ayer' ? 7 : Math.max(1, Math.round((h - d) / 86400000)))); return y; };
    const pd = mueve(d); let ph = rango === 'mesant' ? new Date(d) : mueve(corte);
    const texto = { hoy: 'hace una semana a esta hora', ayer: 'el mismo día de la semana pasada', 7: 'los 7 días anteriores', mes: 'los mismos días del mes pasado', mesant: 'el mes anterior', trim: 'el mismo tramo del trimestre pasado', pers: 'el periodo anterior' }[rango];
    return { pd, ph, conHoy: corte < h, texto };
  }
  let turno = 0;
  // Comparación de las tarjetas: se pide después de pintar, para no retrasar lo principal.
  async function comparar(ids, d, h, delivery, act) {
    const n = turno; const { pd, ph, conHoy, texto } = anterior(d, h);
    // El delivery de hoy no llega hasta mañana: tampoco se cuenta el día equivalente de antes.
    const finDel = new Date(ph); if (conHoy || ph.getHours() + ph.getMinutes() === 0) finDel.setDate(finDel.getDate() - 1);
    try {
      const [loc, del] = await Promise.all([
        Promise.all(ids.map(async id => { const [ts, im] = await Promise.all([api.ticketsEntre(id, pd.toISOString(), ph.toISOString()), api.ventasImportadasEntre ? api.ventasImportadasEntre(id, pd.toISOString(), ph.toISOString()) : []]); return [...ts, ...im.filter(v => v.estado === 'pagada')]; })),
        finDel >= pd ? api.deliveryEntre(iso(pd), iso(finDel)) : []]);
      if (n !== turno) return;
      const L = loc.flat(), dd = del.filter(r => ids.includes(r.local)); const s = (a, k) => a.reduce((x, y) => x + (+y[k] || 0), 0);
      const vL = s(L, 'total'), p = pl => s(dd.filter(r => r.plataforma === pl), 'ventas');
      // Si falta por volcar un canal que antes sí tenía ventas, no se compara (saldría una caída que no existe).
      const falta = pl => !delivery.some(r => r.plataforma === pl) && p(pl) > 0;
      const chip = (id, a, b) => { const el = document.querySelector(`[data-comp="${id}"]`); if (!el || !b) return; const x = (a - b) * 100 / b; const c = x > .5 ? 'sube' : x < -.5 ? 'baja' : 'igual';
        el.innerHTML = `<em class="ev-d ${c}" title="${euros2(id, b)} ${texto}">${c === 'sube' ? '▲' : c === 'baja' ? '▼' : '='} ${Math.abs(x).toFixed(Math.abs(x) < 10 ? 1 : 0).replace('.', ',')} %</em>`; };
      const euros2 = (id, v) => id === 'tickets' ? v + ' tickets' : euros(Math.round(v));
      const sinDel = !conHoyDia(d, h) && (falta('uber') || falta('glovo'));
      if (!sinDel) chip('total', act.total, vL + p('uber') + p('glovo'));
      chip('local', act.ventas, vL); chip('tickets', act.tickets, L.length); if (act.tickets && L.length) chip('tm', act.ventas / act.tickets, vL / L.length);
      if (!falta('uber')) chip('uber', act.uber, p('uber')); if (!falta('glovo')) chip('glovo', act.glovo, p('glovo'));
      $('#pn-comp').textContent = 'Los porcentajes comparan con ' + texto + (sinDel ? '. Falta por volcar delivery de este periodo: el total no se compara.' : '.');
    } catch (e) { if (n === turno) $('#pn-comp').textContent = ''; }
  }
  const conHoyDia = (d, h) => h - d <= 90000000 && h > new Date();

  async function cargar() {
    const n = ++turno;
    document.querySelectorAll('[data-prng]').forEach(b => b.classList.toggle('b-ok', b.dataset.prng === rango));
    const [d, h] = calcRango(rango); const ult = new Date(h); ult.setDate(ult.getDate() - 1);
    const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    $('#pn-fecha').textContent = rango === 'hoy' || rango === 'ayer'
      ? cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))
      : `${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${ult.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    const di = d.toISOString(), hi = h.toISOString();
    let datos, delivery = [], resumenes = [];
    // % de coste para lo que no tiene escandallo: el mismo de los ajustes de Delivery/Informes (30 % si no hay).
    try { const aj = await api.ajustesDelivery(); if (aj && aj.coste_pct_sin_detalle != null) PCT_SIN = +aj.coste_pct_sin_detalle; } catch (e) {}
    try {
      [datos, delivery, resumenes] = await Promise.all([
        Promise.all(ids.map(async id => {
          const [ts, costes, imp, carta] = await Promise.all([api.ticketsEntre(id, di, hi), api.costes(id).catch(() => ({})),
            api.ventasImportadasEntre ? api.ventasImportadasEntre(id, di, hi) : [], api.carta(id).catch(() => ({}))]);
          return { id, ts, costes, carta, imp: imp.filter(v => v.estado === 'pagada') };
        })),
        api.deliveryEntre(iso(d), iso(ult)),
        // El agente vuelca el día anterior: se enseña siempre su último resumen (hasta 10 días atrás).
        api.resumenesDelivery(iso(new Date(ult.getTime() - 10 * 86400000)), iso(new Date())).catch(() => []),
      ]);
    } catch (ex) { if (n !== turno) return; $('#pn-kpis').innerHTML = `<p class="aviso">${esc(OP.mensajeError(ex))}</p>`; $('#pn-canales').innerHTML = ''; return; }
    if (n !== turno) return;   // se ha pulsado otro periodo mientras cargaba
    // Delivery: si se mira un local, sólo el suyo.
    delivery = delivery.filter(r => ids.includes(r.local)); resumenes = resumenes.filter(r => ids.includes(r.local) || r.local === 'general');
    $('#pn-comp').textContent = '';
    comparar(ids, d, h, delivery, pinta(datos, delivery, resumenes, d, h));
  }

  function pinta(datos, delivery, resumenes, d, h) {
    // ── Cálculo ──
    const porLocal = {}; const prods = new Map(); const porHora = {}; const porDia = {}; const metodos = {};
    let ventas = 0, base = 0, gasto = 0, tickets = 0, sinCoste = 0, baseConCoste = 0, imp = 0, sala = 0, web = 0, estimado = 0;
    const unDia = (h - d) <= 86400000 + 3600000;
    const clave = f => unDia ? new Date(f).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }) : iso(new Date(f));
    datos.forEach(({ id, ts, costes, imp: importadas }) => {
      const L = porLocal[id] = porLocal[id] || { ventas: 0, base: 0, gasto: 0, tickets: 0, delivery: 0, deliveryPedidos: 0, imp: 0, sala: 0, web: 0, uber: 0, glovo: 0, uberPed: 0, glovoPed: 0 };
      ts.forEach(t => {
        const b = (t.desglose_iva || []).reduce((s, x) => s + x.base, 0);
        ventas += t.total; base += b; tickets++; L.ventas += t.total; L.base += b; L.tickets++;
        // Sala = ticket con cuenta del TPV; web/recogida = ticket sin cuenta (pedido de la web).
        if (t.cuenta_id) { sala += t.total; L.sala += t.total; } else { web += t.total; L.web += t.total; }
        metodos[t.metodo] = (metodos[t.metodo] || 0) + t.total;
        const k = clave(t.fecha); (unDia ? porHora : porDia)[k] = ((unDia ? porHora : porDia)[k] || { propio: 0, delivery: 0 }); (unDia ? porHora : porDia)[k].propio += t.total;
        let costeTicket = 0, todoConCoste = true;
        (t.lineas || []).forEach(l => {
          // Sin escandallo: se estima con el % de ajustes sobre la venta sin IVA (como en Informes).
          const c = costes[l.producto]; const g = c ? c.coste * l.cantidad : Math.round(l.unitario * l.cantidad / 1.1 * PCT_SIN / 100);
          if (!c) { todoConCoste = false; sinCoste += l.unitario * l.cantidad; estimado += g; }
          costeTicket += g;
          const kp = clavePr(l.nombre); const p = prods.get(kp) || { nombre: l.nombre, uds: 0, ventas: 0, gasto: 0, conCoste: !!c, canales: new Set() };
          p.uds += l.cantidad; p.ventas += l.unitario * l.cantidad; p.gasto += g; p.conCoste = p.conCoste || !!c; p.canales.add(t.cuenta_id ? 'sala' : 'web'); prods.set(kp, p);
        });
        gasto += costeTicket; L.gasto += costeTicket; if (todoConCoste) baseConCoste += b;
      });
      importadas.forEach(v => { imp += v.total; L.imp += v.total; L.ventas += v.total; ventas += v.total; tickets++; L.tickets++; sala += v.total; L.sala += v.total;
        // Last App no trae productos: su coste se estima con el % de ajustes, para que margen y ventas hablen de lo mismo.
        const bi = v.base != null ? +v.base : Math.round(v.total / 1.1), gi = Math.round(bi * PCT_SIN / 100);
        base += bi; L.base += bi; gasto += gi; L.gasto += gi; estimado += gi; sinCoste += v.total;
        const mt = v.metodo || 'sin_detalle'; metodos[mt] = (metodos[mt] || 0) + v.total;
        const k = clave(v.fecha); const o = (unDia ? porHora : porDia); o[k] = o[k] || { propio: 0, delivery: 0 }; o[k].propio += v.total; });
    });
    const sinNeto = new Set(delivery.filter(r => r.plataforma === 'uber' && r.neto == null).map(r => r.fecha)).size;
    let dVentas = 0, dNeto = 0, dPedidos = 0, dBase = 0, dGasto = 0;
    // Coste por nombre de cada local (para casar los productos de Uber y Glovo con la carta).
    const costesNom = {}; datos.forEach(({ id, costes, carta }) => { const m = costesNom[id] = new Map(); ((carta || {}).productos || []).forEach(p => { const c = costes[p.id]; if (c && c.coste != null && !m.has(clavePr(p.nombre))) m.set(clavePr(p.nombre), c.coste); }); });
    const costeDel = (local, nom) => { const m = costesNom[local] || [...Object.values(costesNom)][0]; if (!m) return null; const k = clavePr(nom); if (m.has(k)) return m.get(k);
      for (const [n, c] of m) if (n.length > 5 && (k.startsWith(n + ' ') || n.startsWith(k + ' '))) return c; return null; }; const dPlat = { uber: { ventas: 0, pedidos: 0 }, glovo: { ventas: 0, pedidos: 0 } };
    delivery.forEach(r => {
      dVentas += r.ventas; if (r.plataforma === 'uber') dNeto += r.neto ?? 0; dPedidos += r.pedidos;   // Glovo: su neto no descuenta la comisión (va en factura)
      dPlat[r.plataforma].ventas += r.ventas; dPlat[r.plataforma].pedidos += r.pedidos;
      const L = porLocal[r.local] = porLocal[r.local] || { ventas: 0, base: 0, gasto: 0, tickets: 0, delivery: 0, deliveryPedidos: 0, imp: 0, sala: 0, web: 0, uber: 0, glovo: 0, uberPed: 0, glovoPed: 0 };
      L.delivery += r.ventas; L.deliveryPedidos += r.pedidos; L[r.plataforma] += r.ventas; L[r.plataforma + 'Ped'] += r.pedidos;
      if (!unDia) { porDia[r.fecha] = porDia[r.fecha] || { propio: 0, delivery: 0 }; porDia[r.fecha].delivery += r.ventas; }
      // Gasto en producto del delivery: productos del día (pedido a pedido) × escandallo; lo que no casa, al % de ajustes.
      const bD = Math.round(r.ventas / 1.1); let cubierto = 0, gD = 0;
      const items = (r.detalle && Array.isArray(r.detalle.productos)) ? r.detalle.productos : [];
      items.forEach(x => { const nom = x.nombre || x.producto; const u = +(x.uds || x.unidades || 0); const v = Math.round((+x.ventas_eur || 0) * 100); if (!nom || !u || !v) return;
        const c = costeDel(r.local, nom); const g = c != null ? c * u : Math.round(v / 1.1 * PCT_SIN / 100);
        if (c == null) { sinCoste += v; estimado += g; }
        cubierto += v; gD += g;
        const key = clavePr(nom); const p = prods.get(key) || { nombre: nom.split('·')[0].trim(), uds: 0, ventas: 0, gasto: 0, conCoste: c != null, canales: new Set() };
        p.uds += u; p.ventas += v; p.gasto += g; p.conCoste = p.conCoste || c != null; (p.canales = p.canales || new Set()).add(r.plataforma); prods.set(key, p); });
      const resto = Math.max(0, r.ventas - cubierto); if (resto) { const g = Math.round(resto / 1.1 * PCT_SIN / 100); gD += g; estimado += g; sinCoste += resto; }
      gasto += gD; base += bD; L.gasto += gD; L.base += bD; dBase += bD; dGasto += gD;
    });
    const total = ventas + dVentas;
    const fc = pct(gasto, base);   // % sobre ventas sin IVA de todos los canales (Last App, estimado)
    const margen = base - gasto;
    const cobertura = base ? Math.round((1 - sinCoste / Math.max(1, ventas - imp)) * 100) : 100;
    const nivel = fc === 0 ? '' : fc <= 30 ? 'bien' : fc <= 33 ? 'ojo' : 'mal';   // mismas referencias que Análisis y Recomendaciones

    // ── KPIs ──
    // Cada tarjeta lleva a su análisis (Ventas → Análisis, Gasto → Gasto en producto, Margen → Rentabilidad…)
    const IR = { 'Ventas totales': ['#analisis', 'Ver el análisis de ventas'], 'Gasto en producto': ['#gasto', 'Ver a dónde va el gasto en producto'], 'Margen bruto': ['#rentabilidad', 'Ver la cuenta de resultados'], 'Ticket medio del local': ['#resumen', 'Ver ventas y facturas'], 'Delivery': ['#delivery', 'Ver Uber y Glovo'] };
    const COMP = { 'Ventas totales': 'total', 'Ticket medio del local': 'tm' };
    const k = (cls, t, v, s, extra = '') => { const ir = IR[t]; return `<${ir ? `a href="${ir[0]}" title="${ir[1]}"` : 'div'} class="pk ${cls}${ir ? ' pk-ir' : ''}"><small>${t}</small><b>${v}</b>${COMP[t] ? `<u class="pk-comp" data-comp="${COMP[t]}"></u>` : ''}${s ? `<span>${s}</span>` : ''}${extra}${ir ? '<i class="pk-flecha" aria-hidden="true">→</i>' : ''}</${ir ? 'a' : 'div'}>`; };
    $('#pn-kpis').innerHTML =
      k('pk-hero', 'Ventas totales', eurK(total), `${tickets + dPedidos} tickets y pedidos`,
        total ? `<div class="pk-barra"><i style="width:${pct(ventas, total)}%"></i><i class="u" style="width:${pct(dPlat.uber.ventas, total)}%"></i><i class="g" style="width:${pct(dPlat.glovo.ventas, total)}%"></i></div>` : '') +
      k('pk-coste ' + nivel, 'Gasto en producto', euros(gasto), base ? `<em>${String(fc).replace('.', ',')} %</em> de lo vendido sin IVA${dBase ? ` (delivery ${String(pct(dGasto, dBase)).replace('.', ',')} %)` : ''}${estimado ? ` · ${euros(estimado)} estimado al ${PCT_SIN} %` : ''}` : 'Sin ventas con detalle de productos',
        base ? `<div class="pk-medidor"><i style="width:${Math.min(100, fc * 2)}%"></i><u style="left:60%" title="30 %"></u></div>` : '') +
      k('', 'Margen bruto', euros(margen), base ? `${String(pct(margen, base)).replace('.', ',')} % sobre ventas sin IVA` : '') +
      k('', 'Ticket medio del local', tickets ? euros(Math.round(ventas / tickets)) : '—', tickets ? `${tickets} tickets en sala y web` : 'Sin tickets todavía');

    // ── Por canal: local (sala + web/recogida), Uber y Glovo ──
    const canal = (cls, t, v, n, s) => `<div class="pc ${cls}"><small><i></i>${t}</small><b>${euros(v)}</b><u class="pk-comp" data-comp="${cls.slice(3)}"></u><span>${s}</span>${total ? `<em>${Math.round(v * 100 / total)} % del total</em>` : ''}</div>`;
    const tm = (v, n) => n ? ` · ticket medio ${euros(Math.round(v / n))}` : '';
    $('#pn-canales').innerHTML =
      canal('pc-local', 'Local', ventas, tickets, `Sala ${euros(sala)} · Web/recogida ${euros(web)}${tm(ventas, tickets)}`) +
      canal('pc-uber', 'Uber Eats', dPlat.uber.ventas, dPlat.uber.pedidos, delivery.length ? `${dPlat.uber.pedidos} pedidos${tm(dPlat.uber.ventas, dPlat.uber.pedidos)}${dNeto ? ` · os quedan ${euros(dNeto)}${sinNeto ? ` (faltan ${sinNeto} días por cerrar)` : ''}` : ''}` : 'Aún sin datos del agente') +
      canal('pc-glovo', 'Glovo', dPlat.glovo.ventas, dPlat.glovo.pedidos, delivery.length ? `${dPlat.glovo.pedidos} pedidos${tm(dPlat.glovo.ventas, dPlat.glovo.pedidos)}` : 'Aún sin datos del agente') ;

    // ── Gráfico ──
    const serie = unDia ? porHora : porDia;
    let claves = Object.keys(serie).sort();
    if (unDia) { const hs = claves.map(Number); const ini = Math.min(12, ...hs), fin = Math.max(23, ...hs); claves = []; for (let i = ini; i <= fin; i++) claves.push(String(i).padStart(2, '0')); }
    else { claves = []; for (let x = new Date(d); x < h; x.setDate(x.getDate() + 1)) claves.push(iso(x)); }
    const max = Math.max(1, ...claves.map(c => (serie[c] || {}).propio + ((serie[c] || {}).delivery || 0) || 0));
    $('#pn-graf-tit').textContent = unDia ? 'Ventas por hora (sala y web)' : 'Ventas por día';
    const ley = document.querySelector('#pn-graf-tit + .ley-mini'); if (ley) ley.hidden = unDia;   // por hora sólo hay sala y web
    $('#pn-graf').innerHTML = claves.map(c => { const v = serie[c] || { propio: 0, delivery: 0 }; const t = v.propio + (v.delivery || 0);
      const et = unDia ? c + 'h' : new Date(c + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: claves.length > 10 ? undefined : 'short' });
      return `<div class="gb" title="${et}: ${euros(t)}"><div class="gb-col"><i class="d" style="height:${(v.delivery || 0) * 100 / max}%"></i><i style="height:${v.propio * 100 / max}%"></i></div><small>${et}</small>${t ? `<em>${eurK(t)}</em>` : ''}</div>`; }).join('')
      || '<p class="nota">Sin ventas en este periodo.</p>';

    // ── Cómo se cobra ──
    const M = { efectivo: ['Efectivo', '#C98A12'], tarjeta: ['Tarjeta', '#2F6A9E'], stripe: ['Online', '#3F7A3A'], invitacion: ['Invitación', '#A89A9D'], mixto: ['Mixto', '#7A6A6D'], sin_detalle: ['Last App (sin detalle)', '#A89A9D'] };
    const filasM = Object.entries(metodos).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    const sumM = filasM.reduce((s, [, v]) => s + v, 0);
    let acc = 0;
    const arcos = filasM.map(([m, v]) => { const ini = acc / sumM, fin = (acc += v) / sumM; const a0 = 2 * Math.PI * ini - Math.PI / 2, a1 = 2 * Math.PI * fin - Math.PI / 2;
      const g = fin - ini > .5 ? 1 : 0; const r = 42, cx = 50, cy = 50;
      return fin - ini >= .999 ? `<circle cx="50" cy="50" r="42" fill="none" stroke="${(M[m] || ['', '#999'])[1]}" stroke-width="14"/>`
        : `<path d="M${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 ${g} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}" fill="none" stroke="${(M[m] || ['', '#999'])[1]}" stroke-width="14"/>`; }).join('');
    $('#pn-cobro').innerHTML = sumM ? `<svg viewBox="0 0 100 100" class="donut">${arcos}<text x="50" y="47" text-anchor="middle">${eurK(sumM)}</text><text x="50" y="60" text-anchor="middle" class="sub">cobrado</text></svg>
      <ul class="leyenda">${filasM.map(([m, v]) => `<li><i style="background:${(M[m] || ['', '#999'])[1]}"></i>${(M[m] || [m])[0]}<b>${euros(v)}</b><span>${Math.round(v * 100 / sumM)} %</span></li>`).join('')}
      ${dVentas ? `<li><i style="background:var(--uber)"></i>Uber Eats<b>${euros(dPlat.uber.ventas)}</b><span>${dPlat.uber.pedidos} ped.</span></li><li><i style="background:var(--glovo)"></i>Glovo<b>${euros(dPlat.glovo.ventas)}</b><span>${dPlat.glovo.pedidos} ped.</span></li>` : ''}</ul>`
      : '<p class="nota">Aún no hay cobros en este periodo.</p>';

    // ── Por local ──
    const locs = Object.entries(porLocal).filter(([, L]) => L.ventas || L.delivery).sort((a, b) => (b[1].ventas + b[1].delivery) - (a[1].ventas + a[1].delivery));
    const maxL = Math.max(1, ...locs.map(([, L]) => L.ventas + L.delivery));
    $('#pn-porlocal').hidden = LOCAL !== '*';   // con un solo local repetía las tarjetas de arriba
    $('#pn-locales').innerHTML = locs.map(([id, L]) => { const f = pct(L.gasto, L.base); const nv = !L.base ? '' : f <= 30 ? 'bien' : f <= 33 ? 'ojo' : 'mal';
      return `<div class="pl"><div class="pl-cab"><b>${esc(nombreLocal(id))}</b><span>${euros(L.ventas + L.delivery)}</span></div>
        <div class="pl-barra"><i style="width:${L.ventas * 100 / maxL}%"></i><i class="u" style="width:${L.uber * 100 / maxL}%"></i><i class="g" style="width:${L.glovo * 100 / maxL}%"></i></div>
        <div class="pl-canales"><span><i class="c-local"></i>Local <b>${euros(L.ventas)}</b><small>Sala ${euros(L.sala)} · Web ${euros(L.web)}</small></span>
          <span><i class="c-uber"></i>Uber <b>${euros(L.uber)}</b><small>${L.uberPed} pedidos</small></span>
          <span><i class="c-glovo"></i>Glovo <b>${euros(L.glovo)}</b><small>${L.glovoPed} pedidos</small></span></div>
        <div class="pl-datos">
        <span>Gasto producto <b class="${nv}">${L.base ? String(f).replace('.', ',') + ' %' : '—'}</b></span><span>Tickets <b>${L.tickets}</b></span></div>
        ${L.imp ? '<small class="nota">Incluye ventas importadas de Last App (sin detalle de productos).</small>' : ''}</div>`; }).join('')
      || '<p class="nota">Sin ventas en este periodo.</p>';

    // ── Lo más vendido ──
    const top = [...prods.values()].sort((a, b) => b.ventas - a.ventas).slice(0, 10);
    const maxP = Math.max(1, ...top.map(p => p.ventas));
    $('#pn-top').innerHTML = top.length ? `<thead><tr><th>Producto</th><th class="num">Uds.</th><th class="num">Ventas</th><th class="num">Coste</th><th class="num">Margen</th><th style="width:28%"></th></tr></thead><tbody>` +
      top.map(p => { const vs = p.ventas / 1.1, mp = pct(vs - p.gasto, vs);   // sin IVA, como en Informes
        return `<tr><td><b>${esc(p.nombre)}</b><small class="pn-tags">${[...(p.canales || [])].map(c => ` <span class="tag ${c === 'uber' ? 'uber' : c === 'glovo' ? 'glovo' : 'gris'}">${({ sala: 'Sala', web: 'Web', uber: 'Uber', glovo: 'Glovo' })[c] || c}</span>`).join('')}${p.conCoste ? '' : ' <span class="tag gris">sin escandallo</span>'}</small></td><td class="num">${p.uds}</td><td class="num">${euros(p.ventas)}</td>
          <td class="num">${p.conCoste ? '' : '≈ '}${euros(p.gasto)}</td><td class="num">${p.conCoste ? `<span class="tag ${mp >= 70 ? 'verde' : mp >= 62 ? '' : 'rojo'}">${String(mp).replace('.', ',')} %</span>` : `<span class="tag gris">≈ ${String(mp).replace('.', ',')} %</span>`}</td>
          <td><div class="mini-barra"><i style="width:${p.ventas * 100 / maxP}%"></i></div></td></tr>`; }).join('') + '</tbody>'
      : '<tbody><tr><td class="nota">Todavía no hay productos vendidos en este periodo.</td></tr></tbody>';
    // ── Destacados: lo más interesante del periodo, de un vistazo ──
    { const D = []; const d = (ico, t, v, sub, cls = '', ir = '') => D.push(`<${ir ? `a href="${ir}"` : 'div'} class="pd ${cls}"><span>${ico}</span><div><small>${t}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div></${ir ? 'a' : 'div'}>`);
      if (top[0]) d('⭐', 'Producto estrella', esc(top[0].nombre), `${Math.round(top[0].uds)} uds · ${euros(top[0].ventas)}`, '', '#marketing');
      const mg = [...prods.values()].filter(p => p.conCoste && p.uds >= 3).sort((a, b) => (b.ventas / 1.1 - b.gasto) - (a.ventas / 1.1 - a.gasto))[0];
      if (mg && (!top[0] || mg.nombre !== top[0].nombre)) d('💎', 'El que más margen deja', esc(mg.nombre), `${euros(Math.round(mg.ventas / 1.1 - mg.gasto))} de margen sin IVA`, '', '#gasto');
      if (locs.length > 1) d('🏆', 'Local que más vende', esc(nombreLocal(locs[0][0])), euros(locs[0][1].ventas + locs[0][1].delivery));
      if (!unDia && claves.length > 2) { const m = claves.map(c => [c, (serie[c] || {}).propio + ((serie[c] || {}).delivery || 0)]).sort((a, b) => b[1] - a[1])[0];
        if (m && m[1]) d('📅', 'Mejor día', new Date(m[0] + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }), euros(m[1])); }
      if (total) d('🛵', 'Peso del delivery', Math.round(dVentas * 100 / total) + ' %', `${dPedidos} pedidos en Uber y Glovo`, dVentas * 100 / total > 45 ? 'ojo' : '', '#delivery');
      if (base) d(fc > 33 ? '⚠️' : '✅', 'Food cost', String(fc).replace('.', ',') + ' %', fc > 33 ? 'Por encima de lo sano: revisa Gasto en producto' : fc > 30 ? 'Vigílalo: objetivo 30 %' : 'En buen nivel', fc > 33 ? 'mal' : fc > 30 ? 'ojo' : 'bien', '#gasto');
      $('#pn-dest').innerHTML = D.length ? `<h2 class="pd-tit">✨ Lo destacado</h2><div class="pds">${D.join('')}</div>` : ''; }
    $('#pn-sincoste').hidden = !sinCoste;
    $('#pn-sincoste').innerHTML = `Hay <b>${euros(sinCoste)}</b> vendidos sin escandallo (bebidas, combos, productos nuevos${imp ? ' y las ventas de Last App, que llegan sin detalle' : ''}). Su coste se <b>estima al ${PCT_SIN} %</b> de la venta sin IVA (${euros(estimado)}); se cambia en Delivery → Ajustes. Para que sea exacto, pon el coste en <a href="#carta">Carta y productos</a>.`;

    // ── Delivery: resumen del agente ──
    const ultimo = resumenes[0] ? resumenes[0].fecha : null;
    const delDia = resumenes.filter(r => r.fecha === ultimo).sort((a, b) => (a.local === 'general' ? -1 : 0) - (b.local === 'general' ? -1 : 0));
    $('#pn-agente').innerHTML = delDia.length ? `<p class="nota" style="margin-top:0">${new Date(ultimo + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>` +
      delDia.map(r => `<div class="ag"><b>${r.local === 'general' ? 'General' : esc(nombreLocal(r.local))}</b><p>${esc(r.texto)}</p>
        ${(r.alertas || []).map(a => `<span class="tag ${a.nivel === 'alta' ? 'rojo' : a.nivel === 'media' ? '' : 'gris'}">${esc(a.texto)}</span>`).join('')}</div>`).join('')
      : '<p class="nota">Cuando el agente de delivery vuelque el día, aquí verás su resumen: cómo ha ido en Uber y Glovo, por local y en general.</p>';
    return { total, ventas, tickets, uber: dPlat.uber.ventas, glovo: dPlat.glovo.ventas };
  }

  document.querySelectorAll('[data-prng]').forEach(b => b.onclick = () => { rango = b.dataset.prng; $('#pn-pers').hidden = rango !== 'pers';
    if (rango === 'pers' && !$('#pn-desde').value) { const [d, h] = calcRango('mesant'); h.setDate(h.getDate() - 1); $('#pn-desde').value = d.toLocaleDateString('sv-SE'); $('#pn-hasta').value = h.toLocaleDateString('sv-SE'); }
    cargar(); });
  ['#pn-desde', '#pn-hasta'].forEach(s => $(s).addEventListener('change', () => { if (rango === 'pers') cargar(); }));
  window.ADMIN = window.ADMIN || {};
  /* ── Avisos (como el "Pendiente de revisión" de Uber): lo que hay que arreglar, con su botón ── */
  async function avisos() {
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    const varios = ids.length > 1; const hoy = iso(new Date());
    const hace30 = new Date(Date.now() - 30 * 86400000).toISOString(), ahora = new Date(Date.now() + 60000).toISOString();
    const L = [];
    const pon = (nivel, txt, btn, href, foco) => L.push({ nivel, txt, btn, href, foco });
    await Promise.all(ids.map(async id => {
      const n = varios ? nombreLocal(id) + ': ' : '';
      const ir = sec => (varios || id !== LOCAL ? `?local=${encodeURIComponent(id)}` : '') + '#' + sec;
      const [loc, ag, caja, rs] = await Promise.all([api.local(id).catch(() => null), api.agotados(id).catch(() => null),
        api.resumenCaja(id).catch(() => null), api.resenas(id, hace30, ahora).catch(() => [])]);
      if (caja && caja.desde && iso(new Date(caja.desde)) < hoy && (caja.tickets || caja.entradas || caja.salidas))
        pon('rojo', `${n}la caja no se cerró: sigue abierta desde el ${new Date(caja.desde).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}.`, 'Ver caja', ir('control'));
      const malas = (rs || []).filter(r => r.nota <= 3 && r.estado !== 'resuelta').length;
      if (malas) pon('rojo', `${n}${malas} ${malas === 1 ? 'reseña mala' : 'reseñas malas'} sin resolver (últimos 30 días).`, 'Responder', ir('resenas'));
      if (loc && loc.acepta_pedidos === false) pon('ambar', `${n}pedidos online en pausa: la web no acepta pedidos para recoger.`, 'Activar', ir('local'), '#l-acepta');
      if (ag && ag.size) pon('azul', `${n}${ag.size} ${ag.size === 1 ? 'producto agotado' : 'productos agotados'} ahora mismo.`, 'Ver carta', ir('carta'));
      // Last App (salas sin TPV propio): lo vuelca el agente de las 10:50 con el día anterior.
      if (id !== 'tomares') try {
        const ayer0 = new Date(); ayer0.setDate(ayer0.getDate() - 1); ayer0.setHours(0, 0, 0, 0);
        const va = await api.ventasImportadasEntre(id, new Date(Date.now() - 6 * 86400000).toISOString(), new Date().toISOString());
        if (new Date().getHours() >= 12 && !(va || []).some(v => new Date(v.fecha) >= ayer0))
          pon('ambar', `${n}Last App sin volcar: no están las ventas de sala de ayer.`, 'Ver ventas', ir('resumen'));
      } catch (e) {}
    }));
    try {
      const res = await api.resumenesDelivery(iso(new Date(Date.now() - 20 * 86400000)), hoy);
      const ult = (res || []).map(r => r.fecha).sort().pop();
      const ayer = iso(new Date(Date.now() - 86400000));
      if (!ult || ult < ayer) pon('ambar', `Uber y Glovo: sin datos ${ult ? 'desde el ' + new Date(ult + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }) : 'todavía'}. El agente de las 10:30 necesita la sesión de este admin abierta en Chrome.`, 'Ver delivery', '#delivery');
    } catch (e) {}
    try {
      const inf = await api.informesDiarios(hoy, hoy);
      if (inf && inf[0] && inf[0].datos) { const r = (inf[0].datos.recomendaciones || []).length;
        pon('azul', `El agente de hoy ha dejado ${r} ${r === 1 ? 'recomendación' : 'recomendaciones'}${inf[0].datos.resumen ? ': ' + String(inf[0].datos.resumen).slice(0, 110) + (String(inf[0].datos.resumen).length > 110 ? '…' : '') : '.'}`, 'Ver', '#recomendaciones'); }
    } catch (e) {}
    const orden = { rojo: 0, ambar: 1, azul: 2 }; L.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
    const ICO = { rojo: '<path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>', ambar: '<path d="M12 21a9 9 0 100-18 9 9 0 000 18zM12 8v4M12 16h.01"/>', azul: '<path d="M12 21a9 9 0 100-18 9 9 0 000 18zM12 16v-4M12 8h.01"/>' };
    $('#pn-avisos').innerHTML = L.length ? `<h2 class="pn-av-tit">Pendiente de revisar <span>${L.length}</span></h2>` + L.map(a => `<div class="pn-av pn-av-${a.nivel}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICO[a.nivel]}</svg><span>${esc(a.txt.charAt(0).toUpperCase() + a.txt.slice(1))}</span>
      <a class="b b-mini" href="${esc(a.href)}"${a.foco ? ` data-foco="${esc(a.foco)}"` : ''}>${a.btn}</a></div>`).join('') : '';
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('#pn-avisos a[href]'); if (!a) return;
    if (a.dataset.foco) try { sessionStorage.setItem('op-admin-foco', a.dataset.foco); } catch (ex) {}
    const h = a.getAttribute('href');
    if (h.startsWith('?')) { e.preventDefault(); const loc = new URLSearchParams(h.split('#')[0]).get('local'); try { localStorage.setItem('op-admin-local', loc); } catch (ex) {} const q = new URLSearchParams(location.search); q.set('local', loc); location.href = location.pathname + '?' + q + '#' + h.split('#')[1]; }
  });

  window.ADMIN.panel = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; if (!iniciado) { iniciado = true; rango = l === 'tomares' && new Date().getHours() >= 13 ? 'hoy' : 'ayer'; } avisos(); const ev = window.OP.evolucion && window.OP.evolucion.cargar(LOCAL, LOCALES); const sl = window.OP.salud && window.OP.salud.cargar(LOCAL, LOCALES); await cargar(); await ev; await sl; }, mostrar() { avisos(); if (window.OP.evolucion) window.OP.evolucion.cargar(LOCAL, LOCALES); if (window.OP.salud) window.OP.salud.cargar(LOCAL, LOCALES); return cargar(); } };
})();
