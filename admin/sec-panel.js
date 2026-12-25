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
  const claveObj = l => l + '|' + new Date().toLocaleDateString('sv-SE').slice(0, 7), objs = () => { try { return JSON.parse(localStorage.getItem('op-objetivo') || '{}'); } catch (e) { return {}; } };
  window.OP.objetivo = { lee: l => objs()[claveObj(l)] || 0, pon(l, v) { const o = objs(); if (v > 0) o[claveObj(l)] = v; else delete o[claveObj(l)]; try { localStorage.setItem('op-objetivo', JSON.stringify(o)); } catch (e) {} } };
  let LOCAL, LOCALES = [], rango = 'ayer', PCT_SIN = 30, iniciado = false;  // Uber/Glovo y Last App llegan al día siguiente: se abre en «Ayer» (Tomares, con TPV propio, en «Hoy» desde las 13 h)
  // Nombre «limpio» para emparejar productos de Uber/Glovo con la carta: sin tildes, sin «Burro», sin lo que va tras «·» o entre paréntesis.
  const clavePr = t => String(t || '').split('·')[0].replace(/\(.*?\)/g, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(burro|burrito) /, '');
  // Efectivo, tarjeta… de una venta. El pago mixto se reparte si el ticket trae sus dos partes.
  const reparteCobro = (o, t, m) => { if (m === 'mixto' && t.cobro_efectivo != null && t.cobro_tarjeta != null) { o.efectivo = (o.efectivo || 0) + t.cobro_efectivo; o.tarjeta = (o.tarjeta || 0) + t.cobro_tarjeta; } else o[m] = (o[m] || 0) + t.total; };
  const COBRO = { efectivo: ['Efectivo', '#F2BC4C'], tarjeta: ['Tarjeta', '#8DC3F2'], stripe: ['Online', '#5CCB95'], mixto: ['Mixto (las dos)', '#D7B9F0'], invitacion: ['Invitación', '#CDBFC2'], sin_detalle: ['Sin indicar', '#CDBFC2'] };
  // Efectivo y tarjeta salen siempre, aunque uno sea 0; el resto, sólo si hay.
  const filasCobro = o => Object.keys({ ...COBRO, ...o }).filter(m => m === 'efectivo' || m === 'tarjeta' || o[m]).map(m => ({ m, v: o[m] || 0, t: (COBRO[m] || [m])[0], c: (COBRO[m] || ['', '#CDBFC2'])[1] }));
  // Importe de las tarjetas de canal: desde 10.000 €, en el móvil se esconden los céntimos (no cabían).
  const eurC = v => Math.abs(v) >= 1000000 ? euros(v).replace(/,\d\d/, '<s class="cts">$&</s>') : euros(v);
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
      const chip = (id, a, b) => { const el = document.querySelector(`[data-comp="${id}"]`); if (!b || !el && id !== 'total') return; const x = (a - b) * 100 / b; const c = x > .5 ? 'sube' : x < -.5 ? 'baja' : 'igual';
        const t = `<em class="ev-d ${c}" title="${euros2(id, b)} ${texto}">${c === 'sube' ? '▲' : c === 'baja' ? '▼' : '='} ${Math.abs(x).toFixed(Math.abs(x) < 10 ? 1 : 0).replace('.', ',')} %</em>`; if (PORT) PORT.chips[id] = t; if (id !== 'total') el.innerHTML = t; chipPortada(); };
      const euros2 = (id, v) => id === 'peds' ? v + ' tickets y pedidos' : euros(Math.round(v));
      const sinDel = !conHoyDia(d, h) && (falta('uber') || falta('glovo'));
      if (!sinDel) chip('total', act.total, vL + p('uber') + p('glovo'));
      chip('local', act.ventas, vL); if (!sinDel) chip('peds', act.tickets + act.pedidos, L.length + s(dd, 'pedidos'));
      if (PORT && !PORT.unDia) { PORT.ref = { total: sinDel ? 0 : vL + p('uber') + p('glovo'), local: vL, uber: falta('uber') ? 0 : p('uber'), glovo: falta('glovo') ? 0 : p('glovo'), texto }; anilloPortada(); } if (act.tickets && L.length) chip('tm', act.ventas / act.tickets, vL / L.length);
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
    } catch (ex) { if (n !== turno) return; $('#pn-kpis').innerHTML = `<p class="aviso">${esc(OP.mensajeError(ex))}</p>`; $('#pn-canales').innerHTML = ''; $('#pn-graf').innerHTML = '<p class="ph-vacio">No se han podido cargar las ventas.</p>'; return; }
    if (n !== turno) return;   // se ha pulsado otro periodo mientras cargaba
    // Delivery: si se mira un local, sólo el suyo.
    delivery = delivery.filter(r => ids.includes(r.local)); resumenes = resumenes.filter(r => ids.includes(r.local) || r.local === 'general');
    $('#pn-comp').textContent = '';
    comparar(ids, d, h, delivery, pinta(datos, delivery, resumenes, d, h)); masDatos();
  }

  function pinta(datos, delivery, resumenes, d, h) {
    // ── Cálculo ──
    const porLocal = {}; const prods = new Map(); const porHora = {}; const porDia = {}; const metodos = {};
    let ventas = 0, base = 0, gasto = 0, tickets = 0, sinCoste = 0, baseConCoste = 0, imp = 0, sala = 0, web = 0, estimado = 0;
    const unDia = (h - d) <= 86400000 + 3600000;
    const clave = f => unDia ? new Date(f).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }) : iso(new Date(f));
    const suma = (k, c, v) => { const S = unDia ? porHora : porDia, o = S[k] = S[k] || { propio: 0, delivery: 0, uber: 0, glovo: 0 }; if (c === 'local') o.propio += v; else { o.delivery += v; o[c] += v; } };
    let delSinHora = 0;   // vendido en Uber y Glovo que llega sin pedido a pedido (no se puede poner en su hora)
    datos.forEach(({ id, ts, costes, imp: importadas }) => {
      const L = porLocal[id] = porLocal[id] || { ventas: 0, base: 0, gasto: 0, tickets: 0, delivery: 0, deliveryPedidos: 0, imp: 0, sala: 0, web: 0, uber: 0, glovo: 0, uberPed: 0, glovoPed: 0 };
      ts.forEach(t => {
        const b = (t.desglose_iva || []).reduce((s, x) => s + x.base, 0);
        ventas += t.total; base += b; tickets++; L.ventas += t.total; L.base += b; L.tickets++;
        // Sala = ticket con cuenta del TPV; web/recogida = ticket sin cuenta (pedido de la web).
        if (t.cuenta_id) { sala += t.total; L.sala += t.total; } else { web += t.total; L.web += t.total; }
        reparteCobro(metodos, t, t.metodo); reparteCobro(L.cobro = L.cobro || {}, t, t.metodo);
        const k = clave(t.fecha); suma(k, 'local', t.total);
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
        const mt = v.metodo || 'sin_detalle'; reparteCobro(metodos, v, mt); reparteCobro(L.cobro = L.cobro || {}, v, mt);
        const k = clave(v.fecha); suma(k, 'local', v.total); });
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
      if (!unDia) suma(r.fecha, r.plataforma, r.ventas);
      else { let con = 0; ((r.detalle && r.detalle.pedidos) || []).forEach(x => { const hh = parseInt(x.hora, 10), v = Math.round((+x.sub || 0) * 100); if (!(hh >= 0) || !v || (x.estado && x.estado !== 'completado')) return; con += v; suma(String(hh).padStart(2, '0'), r.plataforma, v); }); delSinHora += Math.max(0, r.ventas - con); }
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
    const COMP = { 'Ticket medio del local': 'tm', 'Tickets y pedidos': 'peds' };
    const k = (cls, t, v, s, extra = '') => { const ir = IR[t]; return `<${ir ? `a href="${ir[0]}" title="${ir[1]}"` : 'div'} class="pk ${cls}${ir ? ' pk-ir' : ''}"><small>${t}</small><b>${v}</b>${COMP[t] ? `<u class="pk-comp" data-comp="${COMP[t]}"></u>` : ''}${s ? `<span>${s}</span>` : ''}${extra}${ir ? '<i class="pk-flecha" aria-hidden="true">→</i>' : ''}</${ir ? 'a' : 'div'}>`; };
    $('#pn-kpis').innerHTML =
      k('pk-coste ' + nivel, 'Gasto en producto', euros(gasto), base ? `<em>${String(fc).replace('.', ',')} %</em> de lo vendido sin IVA${dBase ? ` (delivery ${String(pct(dGasto, dBase)).replace('.', ',')} %)` : ''}${estimado ? ` · ${euros(estimado)} estimado al ${PCT_SIN} %` : ''}` : 'Sin ventas con detalle de productos',
        base ? `<div class="pk-medidor"><i style="width:${Math.min(100, fc * 2)}%"></i><u style="left:60%" title="30 %"></u></div>` : '') +
      k('', 'Margen bruto', euros(margen), base ? `${String(pct(margen, base)).replace('.', ',')} % sobre ventas sin IVA` : '', base ? `<div class="cv-partes" data-tt="Producto ${euros(gasto)} · Margen ${euros(margen)}"><i style="flex:${Math.max(0, margen)};background:var(--nopal)"></i><i style="flex:${gasto};background:var(--resto)"></i></div>` : '') +
      k('', 'Ticket medio del local', tickets ? euros(Math.round(ventas / tickets)) : '—', tickets ? `${tickets} tickets en sala y web` : 'Sin tickets todavía', '<div class="pn-spark" data-spark="tm"></div>') +
      k('', 'Tickets y pedidos', String(tickets + dPedidos), `${tickets} en el local · ${dPlat.uber.pedidos} Uber · ${dPlat.glovo.pedidos} Glovo`, '<div class="pn-spark" data-spark="n"></div>');

    // ── Por canal: local (sala + web/recogida), Uber y Glovo ──
    const canal = (cls, t, v, n, s) => `<button type="button" class="pc ${cls}" data-pncanal="${cls.slice(3)}" aria-pressed="false" title="Ver sólo ${t}"><small><i></i>${t}</small><b>${eurC(v)}</b><u class="pk-comp" data-comp="${cls.slice(3)}"></u><span>${s}</span>${total ? `<em>${Math.round(v * 100 / total)} %</em>` : ''}</button>`;
    const tm = (v, n) => n ? ` · ticket medio ${euros(Math.round(v / n))}` : '';
    $('#pn-canales').innerHTML =
      canal('pc-local', 'Local', ventas, tickets, `Sala ${euros(sala)} · Web/recogida ${euros(web)}${tm(ventas, tickets)}`) +
      canal('pc-uber', 'Uber Eats', dPlat.uber.ventas, dPlat.uber.pedidos, delivery.length ? `${dPlat.uber.pedidos} pedidos${tm(dPlat.uber.ventas, dPlat.uber.pedidos)}${dNeto ? ` · os quedan ${euros(dNeto)}${sinNeto ? ` (faltan ${sinNeto} días por cerrar)` : ''}` : ''}` : 'Aún sin datos del agente') +
      canal('pc-glovo', 'Glovo', dPlat.glovo.ventas, dPlat.glovo.pedidos, delivery.length ? `${dPlat.glovo.pedidos} pedidos${tm(dPlat.glovo.ventas, dPlat.glovo.pedidos)}` : 'Aún sin datos del agente') +
      (ventas ? (() => { const F = filasCobro(metodos), s = F.reduce((a, f) => a + f.v, 0) || 1;
        return `<div class="pn-ef" id="pn-ef"><small>Cobrado en el local</small><ul>${F.map(f => `<li class="${f.m === 'efectivo' || f.m === 'tarjeta' ? 'gr' : ''}"><span><i style="background:${f.c}"></i>${esc(f.t)}</span><b>${euros(f.v)}</b><em>${Math.round(f.v * 100 / s)} %</em></li>`).join('')}</ul><div class="pn-ef-b" aria-hidden="true">${F.filter(f => f.v > 0).map(f => `<i style="flex:${f.v};background:${f.c}"></i>`).join('')}</div></div>`; })() : '');

    // ── Gráfico ──
    const serie = unDia ? porHora : porDia;
    let claves = Object.keys(serie).sort();
    if (unDia) { const hs = claves.map(Number), noche = claves.filter(c => +c < 5); const ini = Math.min(12, ...hs.filter(x => x >= 5)); claves = []; for (let i = ini; i <= 23; i++) claves.push(String(i).padStart(2, '0')); claves.push(...noche); }
    else { claves = []; for (let x = new Date(d); x < h; x.setDate(x.getDate() + 1)) claves.push(iso(x)); }
    PORT = { d, h, unDia, claves, serie, total, ventas, uber: dPlat.uber.ventas, glovo: dPlat.glovo.ventas, tickets, pedidos: dPedidos, delSinHora, normal: null, ref: null, chips: {} };
    portada();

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
        <span>Gasto producto <b class="${nv}">${L.base ? String(f).replace('.', ',') + ' %' : '—'}</b></span><span>Tickets <b>${L.tickets}</b></span>${L.ventas ? filasCobro(L.cobro || {}).map(f => `<span>${esc(f.t)} <b>${euros(f.v)}</b></span>`).join('') : ''}</div>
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
    { const D = []; const d = (ico, t, v, sub, cls = '', ir = '') => D.push(`<${ir ? `a href="${ir}"` : 'div'} class="pd ${cls}"><span>${OP.ico(ico)}</span><div><small>${t}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div></${ir ? 'a' : 'div'}>`);
      if (top[0]) d('estrella', 'Producto estrella', esc(top[0].nombre), `${Math.round(top[0].uds)} uds · ${euros(top[0].ventas)}`, '', '#marketing');
      const mg = [...prods.values()].filter(p => p.conCoste && p.uds >= 3).sort((a, b) => (b.ventas / 1.1 - b.gasto) - (a.ventas / 1.1 - a.gasto))[0];
      if (mg && (!top[0] || mg.nombre !== top[0].nombre)) d('joya', 'El que más margen deja', esc(mg.nombre), `${euros(Math.round(mg.ventas / 1.1 - mg.gasto))} de margen sin IVA`, '', '#gasto');
      if (locs.length > 1) d('copa', 'Local que más vende', esc(nombreLocal(locs[0][0])), euros(locs[0][1].ventas + locs[0][1].delivery));
      if (!unDia && claves.length > 2) { const m = claves.map(c => [c, (serie[c] || {}).propio + ((serie[c] || {}).delivery || 0)]).sort((a, b) => b[1] - a[1])[0];
        if (m && m[1]) d('dia', 'Mejor día', new Date(m[0] + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }), euros(m[1])); }
      if (total) d('moto', 'Peso del delivery', Math.round(dVentas * 100 / total) + ' %', `${dPedidos} pedidos en Uber y Glovo`, dVentas * 100 / total > 45 ? 'ojo' : '', '#delivery');
      $('#pn-dest').innerHTML = D.length ? `<h2 class="pd-tit">Lo destacado</h2><div class="pds">${D.join('')}</div>` : ''; }
    $('#pn-sincoste').hidden = !sinCoste;
    $('#pn-sincoste').innerHTML = `Hay <b>${euros(sinCoste)}</b> vendidos sin escandallo (bebidas, combos, productos nuevos${imp ? ' y las ventas de Last App, que llegan sin detalle' : ''}). Su coste se <b>estima al ${PCT_SIN} %</b> de la venta sin IVA (${euros(estimado)}); se cambia en Delivery → Ajustes. Para que sea exacto, pon el coste en <a href="#carta">Carta y productos</a>.`;

    // ── Delivery: resumen del agente ──
    const ultimo = resumenes[0] ? resumenes[0].fecha : null;
    const delDia = resumenes.filter(r => r.fecha === ultimo).sort((a, b) => (a.local === 'general' ? -1 : 0) - (b.local === 'general' ? -1 : 0));
    $('#pn-agente').innerHTML = delDia.length ? `<p class="nota" style="margin-top:0">${new Date(ultimo + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>` +
      delDia.map(r => `<div class="ag"><b>${r.local === 'general' ? 'General' : esc(nombreLocal(r.local))}</b><p>${esc(r.texto)}</p>
        ${(r.alertas || []).map(a => `<span class="tag ${a.nivel === 'alta' ? 'rojo' : a.nivel === 'media' ? '' : 'gris'}">${esc(a.texto)}</span>`).join('')}</div>`).join('')
      : '<p class="nota">Cuando el agente de delivery vuelque el día, aquí verás su resumen: cómo ha ido en Uber y Glovo, por local y en general.</p>';
    return { total, ventas, tickets, pedidos: dPedidos, uber: dPlat.uber.ventas, glovo: dPlat.glovo.ventas };
  }

  /* ══ Portada: la cifra grande, el gráfico por horas o días y los canales, que se pulsan para verlos solos ══ */
  let PORT = null, solo = '';
  const chipPortada = () => { $('#pn-h-comp').innerHTML = (PORT && PORT.chips[solo || 'total']) || ''; };
  const NC = { local: 'Local', uber: 'Uber Eats', glovo: 'Glovo' };
  function portada() {
    const P = PORT; if (!P) return; const cs = solo ? [solo] : ['local', 'uber', 'glovo'];
    const val = (c, x) => x === 'local' ? (P.serie[c] || {}).propio || 0 : (P.serie[c] || {})[x] || 0, tot = c => cs.reduce((s, x) => s + val(c, x), 0);
    const nor = c => P.normal && P.normal.h ? cs.reduce((s, x) => s + ((P.normal.h[+c < 5 ? +c + 24 : +c] || {})[x] || 0), 0) : 0;
    const max = Math.max(1, ...P.claves.map(c => Math.max(tot(c), nor(c)))), cifra = solo === 'local' ? P.ventas : solo ? P[solo] : P.total;
    $('#pn-h-tit').textContent = solo ? 'Ventas en ' + NC[solo] : 'Ventas totales';
    rueda($('#pn-h-num'), euros(cifra)); P.cifra = cifra;
    const mejor = P.claves.filter(tot).sort((a, b) => tot(b) - tot(a))[0], et = c => P.unDia ? +c + ' h' : new Date(c + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    $('#pn-h-sub').textContent = P.sub = `${solo === 'local' ? P.tickets + ' tickets' : solo ? '' : (P.tickets + P.pedidos) + ' tickets y pedidos'}${mejor ? `${solo && solo !== 'local' ? 'lo' : ' · lo'} más fuerte, ${P.unDia ? 'a las ' + et(mejor) : 'el ' + et(mejor)} (${euros(tot(mejor))})` : ''}`;
    const paso = Math.ceil(P.claves.length / 16);
    $('#pn-graf').innerHTML = P.claves.some(tot) ? P.claves.map((c, i) => { const t = tot(c), n = nor(c), nom = P.unDia ? `De ${+c} a ${(+c + 1) % 24} h` : new Date(c + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      const tt = `${nom}: ${euros(t)}${cs.length > 1 && t ? ' (' + cs.filter(x => val(c, x)).map(x => NC[x] + ' ' + euros(val(c, x))).join(' · ') + ')' : ''}${n ? ' · lo normal: ' + euros(Math.round(n)) : ''}`;
      return `<${P.unDia ? 'div' : `button type="button" data-pndia="${c}"`} class="ph-b${c === mejor ? ' top' : ''}"${P.unDia ? '' : ` aria-label="${esc(tt)}. Ver este día"`}><span>${n ? `<s style="bottom:${n * 100 / max}%"></s>` : ''}${['glovo', 'uber', 'local'].filter(x => cs.includes(x)).map(x => `<i class="${x}" style="height:${val(c, x) * 100 / max}%"></i>`).join('')}</span><small>${i % paso ? '' : P.unDia ? +c : +c.slice(8)}</small></${P.unDia ? 'div' : 'button'}>`; }).join('') : '<p class="ph-vacio">Sin ventas en este periodo todavía.</p>';
    $('#pn-h-pie').textContent = [P.unDia && P.normal && P.normal.h ? `La raya marca lo normal un ${P.normal.dia}` : P.unDia ? '' : 'Pulsa un día para abrirlo', P.unDia && P.delSinHora > 100 && solo !== 'local' ? `${euros(P.delSinHora)} de delivery sin hora no salen en el gráfico` : ''].filter(Boolean).join(' · ');
    document.querySelectorAll('[data-pncanal]').forEach(b => { const on = b.dataset.pncanal === solo; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); b.classList.toggle('off', !!solo && !on); });
    if ($('#pn-ef')) $('#pn-ef').hidden = !!solo && solo !== 'local';   // el cobro es sólo del local
    anilloPortada(); chipPortada(); preparaViaje();
  }
  // Anillo: un día, frente a lo normal ese día de la semana; un periodo, frente al anterior.
  function anilloPortada() {
    if (hasta != null) return;
    const P = PORT, el = $('#pn-h-anillo'), k = solo || 'total', a = solo === 'local' ? P.ventas : solo ? P[solo] : P.total; let b = 0, txt = '', act = a;
    if (P.unDia && P.normal) { const n = P.normal; b = n.parcial ? (solo && solo !== 'local' ? 0 : n.local) : n[k]; if (n.parcial) act = P.ventas; txt = n.parcial ? `de lo normal un ${n.dia} a esta hora, en el local` : `de un ${n.dia} normal`; }
    else if (!P.unDia && P.ref) { b = P.ref[k]; txt = ('de ' + P.ref.texto).replace(/^de el /, 'del '); }
    el.hidden = !b; if (!b) return; const x = act * 100 / b, dif = act - b;
    el.className = 'ph-anillo ' + (x >= 100 ? 'bien' : x >= 85 ? 'ojo' : 'mal');
    el.innerHTML = `<div style="--v:${Math.min(100, x)}"><b>${Math.round(x)} %</b></div><p>${esc(txt)}<strong>${dif >= 0 ? '+' : '−'}${euros(Math.abs(Math.round(dif)))}</strong></p>`;
  }
  // Cifras que ruedan, dígito a dígito. El lector de pantalla oye la cifra entera.
  function rueda(el, txt) { if (el.dataset.t === txt) return; el.dataset.t = txt; el.setAttribute('role', 'img'); el.setAttribute('aria-label', txt); const C = [...txt], H = [...el.children], quieto = document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (H.length !== C.length || H.some((h, i) => h.classList.contains('rd') !== /\d/.test(C[i]))) { el.innerHTML = C.map(c => /\d/.test(c) ? `<i class="rd" aria-hidden="true"><u>${'0123456789'.split('').map(x => `<s>${x}</s>`).join('')}</u></i>` : `<i class="rs" aria-hidden="true">${c === ' ' || c === '\u00a0' ? '&nbsp;' : c}</i>`).join(''); void el.offsetWidth; }
    [...el.children].forEach((h, i) => { if (h.classList.contains('rd')) { h.firstChild.style.transition = quieto ? 'none' : ''; h.firstChild.style.setProperty('--n', C[i]); } else h.innerHTML = /\s/.test(C[i]) ? '&nbsp;' : C[i]; }); }

  /* ══ Moverse por el día (o por el periodo): ratón o dedo sobre el gráfico, la barra de debajo o «Revivir» ══
     Mientras se mueve, la cifra, el anillo y los canales cuentan sólo lo vendido hasta ese momento. */
  let hasta = null, fijo = null, cinta = 0, arrastre = null;
  const valC = (c, x) => x === 'local' ? (PORT.serie[c] || {}).propio || 0 : (PORT.serie[c] || {})[x] || 0;
  const canalesV = () => solo ? [solo] : ['local', 'uber', 'glovo'];
  const acum = (i, xs) => PORT.claves.slice(0, i + 1).reduce((s, c) => s + xs.reduce((a, x) => a + valC(c, x), 0), 0);
  function preparaViaje() { const n = PORT.claves.length, hay = PORT.total > 0 && n > 1, r = $('#pn-viaje'), p = $('#pn-play'); para(); hasta = fijo = null; r.hidden = p.hidden = !hay; $('#pn-portada').classList.remove('viaje'); if (!hay) return;
    r.max = n - 1; r.value = n - 1; r.parentElement.style.setProperty('--n', n); p.querySelector('span').textContent = PORT.unDia ? 'Revivir el día' : 'Revivir el periodo'; luz(n - 1);
    r.setAttribute('aria-valuetext', 'Todo el periodo'); }
  const luz = i => $('#pn-portada').style.setProperty('--px', ((i + .5) * 100 / PORT.claves.length).toFixed(1) + '%');
  function viaja(i) { const P = PORT, n = P.claves.length, r = $('#pn-viaje'); if (i != null && i >= n - 1) i = null; if (i === hasta) return; hasta = i; const cab = $('#pn-portada'), c = P.claves[i]; cab.classList.toggle('viaje', i != null); r.value = i == null ? n - 1 : i;
    const B = document.querySelectorAll('#pn-graf .ph-b'); B.forEach((b, j) => { b.classList.toggle('fut', i != null && j > i); b.classList.toggle('aqui', j === i); });
    document.querySelectorAll('[data-pncanal]').forEach(b => { const x = b.querySelector('b'); if (!x.dataset.v) x.dataset.v = x.innerHTML; x.innerHTML = i == null ? x.dataset.v : eurC(acum(i, [b.dataset.pncanal])); });
    if (i == null) { luz(n - 1); r.setAttribute('aria-valuetext', 'Todo el periodo'); $('#pn-h-tit').textContent = solo ? 'Ventas en ' + NC[solo] : 'Ventas totales'; rueda($('#pn-h-num'), euros(P.cifra)); $('#pn-h-sub').textContent = P.sub; anilloPortada(); return; }
    const v = acum(i, canalesV()), et = P.unDia ? `las ${(+c + 1) % 24} h` : new Date(c + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), tr = canalesV().reduce((s, x) => s + valC(c, x), 0);
    luz(i); $('#pn-h-tit').textContent = `${solo ? NC[solo] + ', hasta' : 'Hasta'} ${P.unDia ? '' : 'el '}${et}`; rueda($('#pn-h-num'), euros(v)); r.setAttribute('aria-valuetext', `Hasta ${et}: ${euros(v)}`);
    $('#pn-h-sub').textContent = tr ? `${euros(tr)} ${P.unDia ? 'en esa hora' : 'ese día'}${canalesV().length > 1 ? ': ' + canalesV().filter(x => valC(c, x)).map(x => NC[x] + ' ' + euros(valC(c, x))).join(' · ') : ''}` : P.unDia ? 'Nada en esa hora' : 'Nada ese día';
    const el = $('#pn-h-anillo'), pt = P.cifra ? v * 100 / P.cifra : 0; el.hidden = false; el.className = 'ph-anillo';
    const nor = P.unDia && P.normal && P.normal.h ? P.claves.slice(0, i + 1).reduce((s, k) => s + canalesV().reduce((a, x) => a + ((P.normal.h[+k < 5 ? +k + 24 : +k] || {})[x] || 0), 0), 0) : 0, dif = v - nor;
    el.innerHTML = `<div style="--v:${Math.min(100, pt)}"><b>${Math.round(pt)} %</b></div><p>${P.unDia ? 'de todo el día' : 'de todo el periodo'}${nor > 100 ? `<strong>${dif >= 0 ? '+' : '−'}${euros(Math.abs(Math.round(dif)))}</strong>frente a lo normal a esa hora` : ''}</p>`; }
  function para() { if (!cinta) return; clearInterval(cinta); cinta = 0; const p = $('#pn-play'); p.classList.remove('va'); p.querySelector('path').setAttribute('d', 'M7 4l13 8-13 8z'); p.querySelector('span').textContent = PORT.unDia ? 'Revivir el día' : 'Revivir el periodo'; }
  $('#pn-play').onclick = () => { if (cinta) { para(); return; } const P = PORT, n = P.claves.length, p = $('#pn-play'); let i = P.claves.findIndex(c => canalesV().some(x => valC(c, x))) - 1; if (fijo != null && fijo < n - 1) i = fijo;
    p.classList.add('va'); p.querySelector('path').setAttribute('d', 'M7 4v16M17 4v16'); p.querySelector('span').textContent = 'Parar'; fijo = null;
    const paso = () => { i++; viaja(Math.max(0, i)); if (i >= n - 1) para(); }; cinta = setInterval(paso, Math.max(140, Math.min(650, 7000 / n))); paso(); };
  $('#pn-viaje').oninput = e => { para(); fijo = +e.target.value; viaja(fijo); };
  { const g = $('#pn-graf'), idx = e => { const r = g.getBoundingClientRect(); return Math.max(0, Math.min(PORT.claves.length - 1, Math.floor((e.clientX - r.left) * PORT.claves.length / r.width))); };
    g.addEventListener('pointermove', e => { if (!PORT || !PORT.total || cinta) return; if (e.pointerType === 'mouse') viaja(idx(e)); else if (arrastre) { if (Math.abs(e.clientX - arrastre.x) > 8) arrastre.va = true; if (arrastre.va) { fijo = idx(e); viaja(fijo); } } });
    g.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') arrastre = { x: e.clientX, va: false }; });
    g.addEventListener('pointerleave', e => { if (PORT && !cinta && e.pointerType === 'mouse') viaja(fijo); });
    g.addEventListener('click', e => { if (arrastre && arrastre.va) { e.stopPropagation(); e.preventDefault(); } arrastre = null; }, true); }

  /* ══ Lo de debajo: sale de OP.claves (28 días de pedidos y 8 semanas de ventas) y se pinta después de lo principal ══ */
  let tanda = 0, calor = { que: 'eur', canal: '' };
  async function masDatos() {
    const C = OP.claves; if (!C) return; C.locales(LOCALES); const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL], n = turno; let D;
    try { D = await C.datos(ids, 28); } catch (e) { console.error(e); ['#pn-mes', '#pn-decide', '#pn-calor'].forEach(x => { $(x).innerHTML = ''; }); $('#pn-vistazo').innerHTML = '<div class="sec-fallo"><div><b>No han cargado las claves de los últimos 28 días</b><small>Las cifras de arriba sí son correctas.</small></div><button type="button" class="b b-mini">Reintentar</button></div>'; $('#pn-vistazo button').onclick = masDatos; return; }
    if (n !== turno || !PORT) return;
    const T = o => o.local.eur + o.uber.eur + o.glovo.eur;
    if (PORT.unDia) { const dia = iso(PORT.d), w = PORT.d.getDay(), parcial = PORT.h > new Date(), ahora = new Date().getHours();
      const S = Object.entries(D.serie).filter(([k, o]) => k !== dia && new Date(k + 'T12:00').getDay() === w && T(o) > 0).slice(-8), m = f => S.length ? S.reduce((s, [, o]) => s + f(o), 0) / S.length : 0;
      const dias = new Set(); for (let x = new Date(D.d); x < D.h; x.setDate(x.getDate() + 1)) if (x.getDay() === w && iso(x) !== dia) dias.add(iso(x));
      const H = {}; D.peds.forEach(p => { if (!dias.has(p.dia)) return; const o = H[p.h] = H[p.h] || { local: 0, uber: 0, glovo: 0 }; o[p.canal] += p.total / dias.size; });
      let hastaAhora = 0; Object.entries(H).forEach(([h, o]) => { if (+h < ahora) hastaAhora += o.local; else if (+h === ahora) hastaAhora += o.local * new Date().getMinutes() / 60; });
      if (S.length >= 3) PORT.normal = { dia: C.DIAS[w], h: Object.keys(H).length ? H : null, parcial, total: m(T), local: parcial ? hastaAhora : m(o => o.local.eur), uber: m(o => o.uber.eur), glovo: m(o => o.glovo.eur) };
      portada(); }
    // Chispas de las últimas dos semanas
    const S14 = Object.entries(D.serie).slice(-14); const spark = { tm: o => o.local.n ? o.local.eur / o.local.n : 0, n: o => o.local.n + o.uber.n + o.glovo.n };
    document.querySelectorAll('[data-spark]').forEach(el => { const fn = spark[el.dataset.spark]; el.innerHTML = C.V.barras(S14.map(([, o]) => fn(o)), null, 13, (v, i) => `${S14[i][0].slice(8)}/${S14[i][0].slice(5, 7)}: ${el.dataset.spark === 'tm' ? euros(Math.round(v)) : v}`) + '<small>últimos 14 días</small>'; });
    vistazo(D); pintaMes(D); pintaCalor(D);
    const R = C.decisiones(D), i = Math.floor(Date.now() / 86400000) % Math.max(1, R.length), dos = R.length > 1 ? [R[i], R[(i + 1) % R.length]] : R;
    $('#pn-decide').innerHTML = dos.length ? C.consejos(dos, 'Dos ideas para hoy') + '<p class="nota"><a href="#recomendaciones">Ver todas las recomendaciones →</a></p>' : '';
  }
  function vistazo(D) { const C = OP.claves, H = C.hallazgos(D); if (!H.length) { $('#pn-vistazo').innerHTML = ''; return; }
    const por = 4, pag = Math.ceil(H.length / por), L = H.slice((tanda % pag) * por, (tanda % pag) * por + por);
    $('#pn-vistazo').innerHTML = `<div class="cv-cab"><div><h2>De un vistazo</h2><p class="nota">${C.pie(D)}</p></div>${pag > 1 ? `<button type="button" class="b b-mini" data-pnmas>Enseñar otras <span class="cv-pag">${tanda % pag + 1}/${pag}</span></button>` : ''}</div><div class="cv-ts">${L.map(x => C.tarjeta(x)).join('')}</div>`;
    const b = $('#pn-vistazo [data-pnmas]'); if (b) b.onclick = () => { tanda++; vistazo(D); $('#pn-vistazo [data-pnmas]').focus(); }; }
  function pintaMes(D) {
    const C = OP.claves, M = C.mes(D), hoy = new Date(), nom = d => d.toLocaleDateString('es-ES', { month: 'long' }), mesA = nom(hoy), mesP = nom(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1));
    const el = $('#pn-mes'); if (!M.van) { el.innerHTML = `<div class="panel"><h2>${mesA.charAt(0).toUpperCase() + mesA.slice(1)}</h2><p class="nota">Mañana, con el primer día cerrado, empieza la previsión del mes.</p></div>`; return; }
    const obj = OP.objetivo.lee(LOCAL), W = 600, A = 190, n = Math.max(M.dias, M.prevAc.length), top = Math.max(M.fin, M.prev, obj, 1) * 1.06, X = i => (i - 1) * W / (n - 1), Y = v => A - v * A / top, ln = L => L.map(([i, v], j) => (j ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
    const act = M.act.map((v, i) => [i + 1, v]), pr = M.proy.map((v, i) => [M.van + i, v]), an = M.prevAc.map((v, i) => [i + 1, v]), dif = M.prev ? (M.fin - M.prev) * 100 / M.prev : null;
    const S = D.serie, T = o => o ? o.local.eur + o.uber.eur + o.glovo.eur : 0, ym = iso(hoy).slice(0, 7), dias = Array.from({ length: M.dias }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`), mx = Math.max(1, ...dias.map(k => T(S[k]))), hueco = (new Date(hoy.getFullYear(), hoy.getMonth(), 1).getDay() + 6) % 7;
    el.innerHTML = `<div class="pn-fila pn-fila-mes"><div class="panel"><div class="panel-cab"><div><h2>Cómo acabará ${mesA}</h2><p class="nota">Lo vendido hasta ayer y, para los días que faltan, la media de cada día de la semana en las últimas 8 semanas</p></div></div>
        <div class="mes-cifras"><div><small>Hasta ayer</small><b>${C.eur0(M.hecho)}</b></div><div class="on"><small>Previsión del mes</small><b>${C.eur0(M.fin)}</b>${dif != null ? `<em class="ev-d ${dif > .5 ? 'sube' : dif < -.5 ? 'baja' : 'igual'}">${dif >= 0 ? '▲' : '▼'} ${C.p1(Math.abs(dif))} % frente a ${mesP}</em>` : ''}</div><div><small>${mesP.charAt(0).toUpperCase() + mesP.slice(1)}</small><b>${C.eur0(M.prev)}</b></div></div>
        ${objetivoHtml(M, obj, C, mesA)}
        <div class="mes-graf"><svg viewBox="0 0 ${W} ${A}" preserveAspectRatio="none" role="img" aria-label="Venta acumulada de ${mesA} frente a ${mesP}"><path d="${ln(act)}L${X(M.van)} ${A}L0 ${A}Z" class="area"/><path d="${ln(an)}" class="ant"/><path d="${ln(pr)}" class="pro"/><path d="${ln(act)}" class="act"/>${obj ? `<path d="M0 ${Y(obj).toFixed(1)}H${W}" class="obj"/>` : ''}</svg>
          <div class="mes-tt">${Array.from({ length: n }, (_, i) => { const a = M.act[i], p = i + 1 > M.van ? M.proy[i + 1 - M.van] : null; return `<i data-tt="Día ${i + 1}: ${a != null ? C.eur0(a) : p != null ? 'previsto ' + C.eur0(p) : '—'}${M.prevAc[i] != null ? ` · ${mesP}: ${C.eur0(M.prevAc[i])}` : ''}"></i>`; }).join('')}</div>
          <div class="mes-eje">${[1, 10, 20, n].map(x => `<span style="left:${(x - 1) * 100 / (n - 1)}%">${x}</span>`).join('')}</div></div>
        <div class="ev-ley"><span><i style="background:var(--burdeos)"></i>${mesA}</span><span><i class="dis"></i>Previsión</span><span><i style="background:var(--gris-d)"></i>${mesP}</span>${obj ? '<span><i style="background:var(--oro)"></i>Objetivo</span>' : ''}</div></div>
      <div class="panel"><div class="panel-cab"><div><h2>Calendario</h2><p class="nota">Más color, más venta. Pulsa un día para abrirlo.</p></div></div>
        <div class="cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<b>${x}</b>`).join('')}${'<span></span>'.repeat(hueco)}${dias.map((k, i) => { const v = T(S[k]), a = v / mx; return v ? `<button type="button" data-pndia="${k}" class="${PORT.unDia && k === iso(PORT.d) ? 'on' : ''}" style="background:color-mix(in srgb,var(--calor1) ${Math.round(10 + a * 90)}%,var(--calor0));color:${a > .66 ? 'var(--calor-t1)' : 'var(--calor-t0)'}" data-tt="${new Date(k + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}: ${C.eur0(v)}"><span>${i + 1}</span><small>${v >= 100000 ? C.p1(v / 100000) + 'k' : Math.round(v / 100)}</small></button>` : `<div class="no"><span>${i + 1}</span></div>`; }).join('')}</div></div></div>`;
  }
  // Objetivo del mes: se guarda en este navegador, uno por local (y otro para todos).
  function objetivoHtml(M, obj, C, mesA) {
    if (!obj) return `<div class="obj vacio"><button type="button" class="b b-mini" data-objpon>Poner un objetivo para ${mesA}</button><span>Te dirá cuánto hay que vender cada día para llegar.</span></div>`;
    const quedan = M.dias - M.van, falta = Math.max(0, obj - M.hecho), dia = quedan ? falta / quedan : 0, resto = M.fin - M.hecho, media = quedan ? resto / quedan : 0, p = M.hecho * 100 / obj, pf = Math.min(100, M.fin * 100 / obj);
    const txt = !falta ? `Conseguido: ya vais ${C.eur0(M.hecho - obj)} por encima.` : !quedan ? `El mes se cerró a ${C.eur0(falta)} del objetivo.` : dia <= media ? `Al ritmo de siempre se llega. Hacen falta <b>${C.eur0(dia)} al día</b> y lo normal estos días son ${C.eur0(media)}.` : `Hacen falta <b>${C.eur0(dia)} al día</b>, ${C.eur0(dia - media)} más de lo normal en los ${quedan} días que quedan.`;
    return `<div class="obj ${!falta || dia <= media ? 'bien' : dia <= media * 1.15 ? 'ojo' : 'mal'}"><div class="obj-cab"><b>Objetivo: ${C.eur0(obj)}</b><strong>${Math.round(p)} %</strong><button type="button" class="b b-mini" data-objpon>Cambiar</button></div><div class="obj-barra"><u style="width:${pf}%"></u><i style="width:${Math.min(100, p)}%"></i></div><p>${txt}</p></div>`;
  }
  $('#pn-mes').addEventListener('click', e => { const b = e.target.closest('[data-objpon]'); if (!b) return; const caja = b.closest('.obj'), v = OP.objetivo.lee(LOCAL);
    caja.className = 'obj edita'; caja.innerHTML = `<form><label>Objetivo de ventas del mes, con IVA<span class="rt-eur"><input type="number" min="0" step="500" inputmode="numeric" value="${v ? v / 100 : ''}" placeholder="100000"><i>€</i></span></label><button class="b b-mini b-ok">Guardar</button>${v ? '<button type="button" class="b b-mini" data-objquita>Quitar</button>' : ''}</form><span>Se guarda en este navegador, sólo para ti.</span>`;
    const repinta = () => OP.claves.datos(LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL], 28).then(pintaMes); const f = caja.querySelector('form'), i = f.querySelector('input'); i.focus();
    f.onsubmit = x => { x.preventDefault(); OP.objetivo.pon(LOCAL, Math.round((+i.value || 0) * 100)); repinta(); }; const q = f.querySelector('[data-objquita]'); if (q) q.onclick = () => { OP.objetivo.pon(LOCAL, 0); repinta(); }; });
  function pintaCalor(D) { const C = OP.claves, b = (g, v, t) => `<button type="button" data-pncal="${g}|${v}" class="${calor[g] === v ? 'activa' : ''}" aria-pressed="${calor[g] === v}">${t}</button>`;
    $('#pn-calor').innerHTML = `<div class="panel-cab"><div><h2>Cuándo se vende</h2><p class="nota">Media por hora de los últimos 28 días</p></div><div class="ev-ctrl"><div class="ev-seg" role="group" aria-label="Qué mirar">${b('que', 'eur', 'Euros')}${b('que', 'n', 'Pedidos')}</div><div class="ev-seg" role="group" aria-label="Canal">${b('canal', '', 'Todo')}${b('canal', 'local', 'Local')}${b('canal', 'uber', 'Uber')}${b('canal', 'glovo', 'Glovo')}</div></div></div>${C.V.calor(C.mapa(D, calor.que, calor.canal), calor.que)}`;
    $('#pn-calor').onclick = e => { const x = e.target.closest('[data-pncal]'); if (!x) return; const [g, v] = x.dataset.pncal.split('|'); calor[g] = v; pintaCalor(D); }; }
  function abreDia(k) { const hoy = new Date(), ay = new Date(); ay.setDate(ay.getDate() - 1); rango = k === iso(hoy) ? 'hoy' : k === iso(ay) ? 'ayer' : 'pers'; $('#pn-pers').hidden = rango !== 'pers'; if (rango === 'pers') { $('#pn-desde').value = k; $('#pn-hasta').value = k; } cargar(); document.querySelector('[data-sec=panel] h1').scrollIntoView({ block: 'center' }); }
  document.querySelector('[data-sec=panel]').addEventListener('click', e => { const c = e.target.closest('[data-pncanal]'); if (c) { solo = solo === c.dataset.pncanal ? '' : c.dataset.pncanal; portada(); return; } const d = e.target.closest('[data-pndia]'); if (d) abreDia(d.dataset.pndia); });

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
    $('#pn-avisos').innerHTML = L.length ? `<h2 class="pn-av-tit">Pendiente de revisar <span>${L.length}</span></h2>` + (() => { const fila = a => `<div class="pn-av pn-av-${a.nivel}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICO[a.nivel]}</svg><span>${esc(a.txt.charAt(0).toUpperCase() + a.txt.slice(1))}</span>
      <a class="b b-mini" href="${esc(a.href)}"${a.foco ? ` data-foco="${esc(a.foco)}"` : ''}>${a.btn}</a></div>`; return L.slice(0, 2).map(fila).join('') + (L.length > 2 ? `<details class="pn-av-mas"><summary>Ver ${L.length === 3 ? 'otro aviso' : 'otros ' + (L.length - 2) + ' avisos'}</summary>${L.slice(2).map(fila).join('')}</details>` : ''); })() : '';
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('#pn-avisos a[href]'); if (!a) return;
    if (a.dataset.foco) try { sessionStorage.setItem('op-admin-foco', a.dataset.foco); } catch (ex) {}
    const h = a.getAttribute('href');
    if (h.startsWith('?')) { e.preventDefault(); const loc = new URLSearchParams(h.split('#')[0]).get('local'); try { localStorage.setItem('op-admin-local', loc); } catch (ex) {} const q = new URLSearchParams(location.search); q.set('local', loc); location.href = location.pathname + '?' + q + '#' + h.split('#')[1]; }
  });

  window.ADMIN.panel = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; if (!iniciado) { iniciado = true; rango = l === 'tomares' && new Date().getHours() >= 13 ? 'hoy' : 'ayer'; } avisos(); const ev = window.OP.evolucion && window.OP.evolucion.cargar(LOCAL, LOCALES); const sl = window.OP.salud && window.OP.salud.cargar(LOCAL, LOCALES); await cargar(); await ev; await sl; }, mostrar() { avisos(); if (window.OP.evolucion) window.OP.evolucion.cargar(LOCAL, LOCALES); if (window.OP.salud) window.OP.salud.cargar(LOCAL, LOCALES); return cargar(); } };
})();
