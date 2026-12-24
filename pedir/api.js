/* ═══════════════════════════════════════════════════════════
   ÓRALE PADRE · capa de datos de pedidos
   Compartida por /pedir (clientes) y /comandas (cocina).

   Dos modos:
   · Supabase (real): pedidos en la base de datos, tiempo real.
   · Demo (?demo en la URL o sin Supabase configurado): todo vive en
     localStorage de este navegador y las pestañas se avisan entre sí.
     Sirve para probar el flujo completo sin tocar la base de datos.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CONFIG = {
    supabaseUrl: 'https://pnpmigcbqgcggtkfkqeh.supabase.co',
    supabaseKey: 'sb_publishable_O52yBoiZ7mtqR4Y1E6JsjQ_L8pK_mUZ',
    // Ponedlo a true cuando hayáis pegado supabase/01-pedidos.sql y subido la carta.
    supabaseListo: true,
  };

  const DEMO = !CONFIG.supabaseListo || new URLSearchParams(location.search).has('demo');

  const ERRORES = {
    CERRADO: 'Ahora mismo no estamos aceptando pedidos online.',
    HORA: 'Esa hora de recogida ya no está disponible. Elige otra.',
    AGOTADO: 'Algo de tu pedido se ha agotado.',
    LIMITE: 'Ya tienes pedidos en marcha. Llámanos si necesitas más.',
  };
  function mensajeError(e) {
    const txt = String((e && (e.message || e.msg)) || e || '');
    const m = txt.match(/^([A-Z]+): (.*)$/);
    return m ? m[2] : (ERRORES[txt] || 'No se ha podido enviar el pedido. Inténtalo de nuevo o llámanos.');
  }

  /* ── Utilidades de horario (hora de Madrid) ───────────────── */
  const TZ = 'Europe/Madrid';
  const PENDIENTES = ['nuevo', 'preparando', 'listo'];   // pedidos sin terminar (se arrastran de días anteriores)
  // " · del 03/12" si el pedido es de otro día (los pendientes de días anteriores siguen saliendo).
  const delDia = p => { const h = partesMadrid(new Date()).fecha; return p && p.dia && p.dia !== h ? ` · del ${p.dia.slice(8, 10)}/${p.dia.slice(5, 7)}` : ''; };
  function partesMadrid(d) {
    const f = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d);
    const o = {}; f.forEach(p => { o[p.type] = p.value; });
    const dias = { lun: 1, mar: 2, mié: 3, jue: 4, vie: 5, sáb: 6, dom: 7 };
    return { y: +o.year, m: +o.month, d: +o.day, hh: +o.hour, mm: +o.minute,
             dow: dias[o.weekday.replace('.', '')] || 0, fecha: `${o.year}-${o.month}-${o.day}` };
  }
  function hhmm(d) { const p = partesMadrid(d); return String(p.hh).padStart(2, '0') + ':' + String(p.mm).padStart(2, '0'); }
  function enHorario(horario, d) {
    const p = partesMadrid(d);
    const t = String(p.hh).padStart(2, '0') + ':' + String(p.mm).padStart(2, '0');
    return (horario[String(p.dow)] || []).some(([a, b]) => t >= a && t <= b);
  }
  /** Franjas de recogida de hoy, cada 10 minutos, desde ahora + minutos de preparación. */
  function franjas(local, ahora = new Date()) {
    const out = []; const min = new Date(ahora.getTime() + local.minutos_prep * 60000);
    const t = new Date(min); t.setSeconds(0, 0);
    t.setMinutes(Math.ceil(t.getMinutes() / 10) * 10);
    const hoy = partesMadrid(ahora).fecha;
    for (let i = 0; i < 144 && partesMadrid(t).fecha === hoy; i++, t.setMinutes(t.getMinutes() + 10)) {
      if (enHorario(local.horario, t)) out.push(new Date(t));
    }
    return out;
  }

  /* ── Cálculo de precios (igual que en el servidor) ─────────── */
  function indexar(carta) {
    const prod = new Map(carta.productos.map(p => [p.id, p]));
    const grupos = new Map(carta.grupos.map(g => [g.id, g]));
    const catDe = new Map();
    carta.categorias.forEach(c => c.productos.forEach(id => catDe.set(id, c)));
    return { prod, grupos, catDe };
  }
  // enLocal = consumo en sala: usa "precio_local" si el producto lo tiene (precio distinto por canal).
  function precioLinea(idx, linea, enLocal = false) {
    const p = idx.prod.get(linea.producto);
    let u = enLocal && Number.isInteger(p.precio_local) ? p.precio_local : p.precio;
    (linea.opciones || []).forEach(oid => {
      p.grupos.forEach(gid => { const o = idx.grupos.get(gid).opciones.find(x => x.id === oid); if (o) u += o.precio; });
    });
    return u;
  }
  /** Lo que el servidor guarda como foto fija de cada línea. */
  /* ── Partes iguales: la parte que paga la siguiente persona (igual que cobrar_parte_igual en el servidor) ── */
  function lineasParteIgual(pedidos, c, partes) {
    const P = c.partes_pagadas ? c.partes : partes, n = (c.partes_pagadas || 0) + 1, rest = P - (c.partes_pagadas || 0);
    const grupos = {};
    pedidos.filter(p => p.estado !== 'cancelado').forEach(p => p.lineas.forEach(l => { const q = l.cantidad - (l.pagadas || 0); if (q > 0) { const k = l.iva || 10; grupos[k] = (grupos[k] || 0) + l.unitario * q; } }));
    const cobrado = { ...(c.partes_cobrado || {}) }, lineas = [];
    Object.keys(grupos).map(Number).sort((a, b) => a - b).forEach(k => {
      const falta = grupos[k] - (cobrado[k] || 0); const parte = rest === 1 ? falta : Math.round(falta / rest);
      if (parte > 0) { lineas.push({ nombre: `Parte ${n} de ${P} · ${c.nombre}${k !== 10 ? ` (IVA ${k} %)` : ''}`, cantidad: 1, unitario: parte, opciones: [], iva: k, parte: true }); cobrado[k] = (cobrado[k] || 0) + parte; }
    });
    return { lineas, cobrado, n, P, rest };
  }
  function fotoLineas(carta, lineas, agotados = new Set(), dow, paraLlevar = true) {
    const idx = indexar(carta);
    return lineas.map(l => {
      const p = idx.prod.get(l.producto);
      if (!p) throw new Error('PRODUCTO: un producto ya no está en la carta');
      if (p.agotado || agotados.has(p.id)) throw new Error(`AGOTADO: ${p.nombre} se ha agotado`);
      const cat = idx.catDe.get(p.id);
      if (dow && cat && cat.dias && !cat.dias.includes(dow)) throw new Error(`DIA: ${p.nombre} no está disponible hoy`);
      const opciones = [];
      (l.opciones || []).forEach(oid => {
        let hit = null;
        p.grupos.forEach(gid => { const o = idx.grupos.get(gid).opciones.find(x => x.id === oid); if (o) hit = { id: o.id, grupo: gid, nombre: o.nombre, precio: o.precio }; });
        if (!hit) throw new Error(`EXTRA: un extra no es válido para ${p.nombre}`);
        opciones.push(hit);
      });
      p.grupos.forEach(gid => {
        const g = idx.grupos.get(gid); const n = opciones.filter(o => o.grupo === gid).length;
        if (n < g.min || n > g.max) throw new Error(`EXTRA: revisa "${g.nombre}" en ${p.nombre}`);
      });
      return { producto: p.id, nombre: p.nombre, cantidad: l.cantidad, unitario: precioLinea(idx, l, !paraLlevar), opciones,
               iva: p.alcohol && paraLlevar ? 21 : 10, nota: l.nota || null };
    });
  }

  /* ── Ticket: total y desglose de IVA (igual que cobrar() en el servidor) ── */
  /** Descuento de una promoción sobre unas líneas (igual que descuento_promo() en el servidor). */
  function descuentoPromo(promo, lineas) {
    const bruto = lineas.reduce((s, l) => s + l.unitario * l.cantidad, 0);
    if (!promo) return 0;
    let d = 0;
    if (promo.tipo === 'porcentaje') d = Math.round(bruto * promo.valor / 100);
    else if (promo.tipo === 'importe') d = Math.min(promo.valor, bruto);
    else {
      let quedan = promo.unidades;
      lineas.filter(l => (promo.productos || []).includes(l.producto)).sort((a, b) => a.unitario - b.unitario).forEach(l => {
        if (quedan <= 0) return; const u = Math.min(l.cantidad, quedan); d += l.unitario * u; quedan -= u;
      });
    }
    return Math.max(0, Math.min(d, bruto));
  }
  /* ── Ticket: total y desglose de IVA (igual que cobrar() en el servidor) ── */
  function calculaTicket(lineas, promo) {
    const porTipo = {};
    lineas.forEach(l => { const t = l.iva || 10; porTipo[t] = (porTipo[t] || 0) + l.unitario * l.cantidad; });
    const bruto = Object.values(porTipo).reduce((a, b) => a + b, 0);
    const descuento = descuentoPromo(promo, lineas);
    // El descuento se reparte entre tipos de IVA en proporción; el resto va al tipo con más importe.
    const tipos = Object.keys(porTipo).map(Number);
    const reparto = Object.fromEntries(tipos.map(t => [t, bruto ? Math.round(descuento * porTipo[t] / bruto) : 0]));
    const mayor = tipos.slice().sort((a, b) => porTipo[b] - porTipo[a])[0];
    if (mayor != null) reparto[mayor] += descuento - Object.values(reparto).reduce((a, b) => a + b, 0);
    const desglose = tipos.sort((a, b) => a - b).map(tipo => {
      const neto = porTipo[tipo] - reparto[tipo]; const base = Math.round(neto / (1 + tipo / 100));
      return { tipo, base, cuota: neto - base };
    });
    return { bruto, descuento, total: bruto - descuento, desglose };
  }
  async function sha256(txt) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  /* ══ Modo demo ════════════════════════════════════════════ */
  const K = { pedidos: 'op-demo-pedidos', locales: 'op-demo-locales', agotados: 'op-demo-agotados',
              cuentas: 'op-demo-cuentas', tickets: 'op-demo-tickets', mesas: 'op-demo-mesas', cartas: 'op-demo-cartas',
              promos: 'op-demo-promos' };
  const LOCAL_DEMO = {
    id: 'tomares', nombre: 'Órale Padre Tomares', telefono: '854 69 86 76', direccion: 'Tomares (Sevilla)',
    acepta_pedidos: true, minutos_prep: 20, serie: 'TOM', pago_local: true, pago_online: true, acepta_reservas: true,
    razon_social: 'La Baba Hasta El Suelo S.L.', cif: 'B56488323', direccion_fiscal: 'Calle Japón 10, 41020 Sevilla',
    // En demo abrimos todo el día para poder probar a cualquier hora.
    horario: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(d => [String(d), [['00:00', '23:59']]])),
  };
  const lee = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch (e) { return def; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  const oyentes = new Set();
  function avisa() { oyentes.forEach(f => f()); }
  window.addEventListener('storage', e => { if (Object.values(K).includes(e.key)) avisa(); });

  const demo = {
    modo: 'demo',
    async carta(local) {
      const propia = lee(K.cartas, {})[local]; if (propia) return propia;
      const r = await fetch(`/pedir/carta-${local}.json`, { cache: 'no-cache' }); return r.json();
    },
    async guardarCarta(local, datos) { const c = lee(K.cartas, {}); c[local] = datos; guarda(K.cartas, c); avisa(); return new Date().toISOString(); },
    async subirFoto(local, archivo) {
      // En demo la foto se guarda dentro de la carta como dataURL (pequeña).
      return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(archivo); });
    },
    async guardarLocal(id, datos) { const l = lee(K.locales, {}); l[id] = { ...(l[id] || {}), ...datos }; guarda(K.locales, l); avisa(); },
    async staffDelLocal() { return [{ email: 'demo@oralepadre.com', rol: 'encargado', ultimo_acceso: new Date().toISOString(), alta: new Date().toISOString() }]; },
    async usuariosEquipo() { return [{ email: 'demo@oralepadre.com', ultimo_acceso: new Date().toISOString(), accesos: { tomares: 'encargado', 'san-luis': 'encargado' }, app_interna: false },
      { email: 'camarero@oralepadre.com', ultimo_acceso: null, accesos: { tomares: 'sala' }, app_interna: false },
      { email: 'cocinero@oralepadre.com', ultimo_acceso: null, accesos: {}, app_interna: true }]; },
    async anadirStaff() { throw new Error('USUARIO: en modo demo no se pueden añadir usuarios'); },
    async cambiarRol() { throw new Error('USUARIO: en modo demo no se pueden cambiar roles'); },
    async quitarStaff() { throw new Error('USUARIO: en modo demo no se pueden quitar usuarios'); },
    async promociones(local) {
      const g = lee(K.promos, {}); if (g[local]) return g[local];
      const carta = await this.carta(local);
      const tacos = carta.productos.filter(p => /^taco /i.test(p.nombre)).map(p => p.id);
      return [
        { id: 'p-emp', codigo: 'EMPLEADOS', nombre: 'Oferta para empleados', tipo: 'porcentaje', valor: 50, productos: [], unidades: 1, requiere_nota: true, activa: true },
        { id: 'p-soc', codigo: 'SOCIOS', nombre: 'Oferta para socios', tipo: 'porcentaje', valor: 100, productos: [], unidades: 1, requiere_nota: true, activa: true },
        { id: 'p-pit', codigo: 'LOSMASPITUFOS', nombre: 'Patrocinio Futsal', tipo: 'porcentaje', valor: 20, productos: [], unidades: 1, requiere_nota: false, activa: true },
        { id: 'p-tac', codigo: 'TUSTACOS', nombre: '2 tacos órale por venir a vernos', tipo: 'producto', valor: 0, productos: tacos, unidades: 2, requiere_nota: false, activa: true },
      ];
    },
    async guardarPromocion(local, promo) {
      const lista = await this.promociones(local);
      if (lista.some(x => x.codigo === promo.codigo.toUpperCase() && x.id !== promo.id)) throw new Error('PROMO: ya existe una promoción con ese código');
      const p = { ...promo, codigo: promo.codigo.toUpperCase(), id: promo.id || uuid() };
      const nueva = promo.id ? lista.map(x => x.id === promo.id ? p : x) : lista.concat(p);
      const g = lee(K.promos, {}); g[local] = nueva; guarda(K.promos, g); avisa(); return p.id;
    },
    async borrarPromocion(local, id) {
      const g = lee(K.promos, {}); g[local] = (await this.promociones(local)).filter(x => x.id !== id); guarda(K.promos, g); avisa();
    },
    async ticketsEntre(local, desde, hasta) { return lee(K.tickets, []).filter(t => (!local || t.local === local) && t.fecha >= desde && t.fecha < hasta); },
    // Facturas completas (con NIF): las guarda pedir/factura.js en este navegador.
    async facturasEntre(local, desde, hasta) { return lee('op-demo-facturas', []).filter(f => f.local === local && f.fecha >= desde && f.fecha < hasta)
      .map(f => ({ ...f, pedida_desde: f.pedida_desde || 'qr' })).sort((a, b) => b.fecha.localeCompare(a.fecha)); },
    async ticketPorRef(local, serie, numero) { return lee(K.tickets, []).find(t => t.local === local && t.serie === serie && +t.numero === +numero) || null; },
    async solicitarFactura(ticket, datos) { return OP.facturas.pedir(ticket, datos); },
    async deliveryEntre(desde, hasta) { return lee('op-demo-delivery', []).filter(r => r.fecha >= desde && r.fecha <= hasta); },
    async resumenesDelivery(desde, hasta) { return lee('op-demo-delivery-res', []).filter(r => r.fecha >= desde && r.fecha <= hasta).sort((a, b) => b.fecha.localeCompare(a.fecha)); },
    async guardarDelivery(filas, resumenes) {
      const c = v => v == null || v === '' ? null : Math.round(+v * 100);
      const ds = lee('op-demo-delivery', []); (filas || []).forEach(f => {
        const r = { local: f.local, fecha: f.fecha, plataforma: f.plataforma, pedidos: +f.pedidos || 0, ventas: c(f.ventas_eur) || 0, comision: c(f.comision_eur),
          anuncios: c(f.anuncios_eur), promociones: c(f.promociones_eur), neto: c(f.neto_eur), cancelados: f.cancelados ?? null, errores: f.errores ?? null,
          valoracion: f.valoracion ?? null, valoracion_tipo: f.valoracion_tipo || null, resenas: f.resenas ?? null, tiempo_prep: f.tiempo_prep ?? null, minutos_cerrado: f.minutos_cerrado ?? null, detalle: f.detalle || null };
        const i = ds.findIndex(x => x.local === r.local && x.fecha === r.fecha && x.plataforma === r.plataforma); if (i >= 0) ds[i] = r; else ds.push(r); });
      guarda('op-demo-delivery', ds);
      const rs = lee('op-demo-delivery-res', []); (resumenes || []).forEach(x => { const i = rs.findIndex(y => y.fecha === x.fecha && y.local === (x.local || 'general'));
        const r = { fecha: x.fecha, local: x.local || 'general', texto: x.texto, alertas: x.alertas || null }; if (i >= 0) rs[i] = r; else rs.push(r); });
      guarda('op-demo-delivery-res', rs); return { filas: (filas || []).length, resumenes: (resumenes || []).length };
    },
    async deliveryMensual(desde, hasta) { return lee('op-demo-delivery-mes', []).filter(r => r.mes >= desde && r.mes <= hasta); },
    async informesDiarios(desde, hasta) { return lee('op-demo-informes', []).filter(r => r.fecha >= desde && r.fecha <= hasta).sort((a, b) => b.fecha.localeCompare(a.fecha)); },
    async guardarDeliveryMensual(filas) { const t = lee('op-demo-delivery-mes', []); (filas || []).forEach(f => { const r = { mes: f.mes.slice(0, 8) + '01', local: f.local || 'general', plataforma: f.plataforma, datos: f.datos };
      const i = t.findIndex(x => x.mes === r.mes && x.local === r.local && x.plataforma === r.plataforma); if (i >= 0) t[i] = r; else t.push(r); }); guarda('op-demo-delivery-mes', t); return (filas || []).length; },
    async guardarInforme(fecha, datos) { const t = lee('op-demo-informes', []).filter(x => x.fecha !== fecha); t.push({ fecha, datos }); guarda('op-demo-informes', t); },
    async costes(local) { return lee('op-demo-costes', {})[local] || {}; },
    async docs(local, tipo) { return lee('op-demo-docs', []).filter(d => d.local === local && (!tipo || d.tipo === tipo)); },
    async guardarDoc(d) { const t = lee('op-demo-docs', []); const x = { ...d, id: d.id || uuid(), actualizado: new Date().toISOString(), creado: d.creado || new Date().toISOString() };
      const i = t.findIndex(y => y.id === x.id); if (i >= 0) t[i] = x; else t.push(x); guarda('op-demo-docs', t); return x; },
    async borrarDoc(id) { guarda('op-demo-docs', lee('op-demo-docs', []).filter(d => d.id !== id)); },
    async cateringPeticiones() { return lee('op-demo-catering-pet', []); },
    async cateringEstado() {},
    async enCasaPedidos() { return lee('op-demo-encasa', []); },
    async enCasaEstado(id, estado) { const l = lee('op-demo-encasa', []); const p = l.find(x => x.id === id); if (p) p.estado = estado; guarda('op-demo-encasa', l); },
    async rascaPanel() { return lee('op-demo-rasca', null); },
    async rascaGuardar(a, ps) { const d = lee('op-demo-rasca', null); Object.assign(d.ajustes, a); ps.forEach(p => Object.assign(d.premios.find(x => x.id === p.id), p)); guarda('op-demo-rasca', d); },
    async rascaReenviar(id) { const d = lee('op-demo-rasca', null); d.ganadores.find(g => g.id === id).email_estado = 'enviado'; guarda('op-demo-rasca', d); },
    async rascaPases(local, n) { return Array.from({ length: n }, (_, i) => 'DEMO' + String(i + 1).padStart(6, '0')); },
    async rascaCanjear(codigo, local) { const d = lee('op-demo-rasca', { ganadores: [] }), c = 'NAVI-' + codigo.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NAVI/, ''), g = d.ganadores.find(x => x.codigo === c);
      if (!g) return { estado: 'no_existe' }; const v = { ...g, nombre: g.premio }; if (g.canjeado) return { ...v, estado: 'canjeado' }; if (g.solo_tomares && local !== 'tomares') return { ...v, estado: 'otro_local' };
      g.canjeado = new Date().toISOString(); g.canjeado_local = local; guarda('op-demo-rasca', d); return { ...v, estado: 'canjeado', recien: true }; },
    async ajustesDelivery() { return lee('op-demo-deliv-ajustes', {}); },
    async guardarAjustesDelivery(d) { guarda('op-demo-deliv-ajustes', d); },
    async guardarCostes(local, costes) { const t = lee('op-demo-costes', {}); t[local] = t[local] || {};
      costes.forEach(c => { if (c.coste == null) delete t[local][c.producto]; else t[local][c.producto] = { producto: c.producto, coste: c.coste, fuente: c.fuente }; });
      guarda('op-demo-costes', t); return costes.length; },
    async analisisDiario(local, desde, hasta) { const cs = lee('op-demo-costes', {})[local] || {}; const m = {};
      lee(K.tickets, []).filter(t => t.local === local).forEach(t => { const z = new Date(t.fecha); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); const f = z.toISOString().slice(0, 10); if (f < desde || f >= hasta) return;
        const r = m[f] = m[f] || { fecha: f, tpv_n: 0, tpv_total: 0, tpv_base: 0, tpv_web: 0, coste_real: 0, venta_con: 0, venta_sin: 0, la_n: 0, la_total: 0 };
        r.tpv_n++; r.tpv_total += t.total; r.tpv_base += (t.desglose_iva || []).reduce((a, x) => a + x.base, 0); if (!t.cuenta_id) r.tpv_web += t.total;
        (t.lineas || []).forEach(l => { const v = l.unitario * l.cantidad; const c = cs[l.producto]; if (c) { r.coste_real += c.coste * l.cantidad; r.venta_con += v; } else r.venta_sin += v; }); });
      return Object.values(m).sort((a, b) => a.fecha.localeCompare(b.fecha)); },
    async guardarLastappDia() { return { ventas: 0, productos: 0 }; },
    async escandallosDetalle() { const L = (n, c, q, u, cu) => ({ tipo: 'ingrediente', nombre: n, cantidad: q, unidad: u, coste_unidad: cu, coste: Math.round(q * cu * 100) });
      return [{ nombre: 'Don Brasa', categoria: 'Burritos', coste: 308, rinde: 1, precios: { local: 11.9, delivery: 13.9 }, lineas: [L('Tortilla 30 cm', 0, 1, 'ud', 0.32), L('Ternera brasa', 0, 0.12, 'kg', 14.5), L('Arroz', 0, 0.08, 'kg', 1.6), L('Frijoles', 0, 0.06, 'kg', 2.2), L('Queso', 0, 0.03, 'kg', 7.9)] },
        { nombre: 'Black Chancho', categoria: 'Burritos', coste: 169, rinde: 1, precios: { local: 10.9 }, lineas: [L('Tortilla 30 cm', 0, 1, 'ud', 0.32), L('Cerdo', 0, 0.12, 'kg', 7.4), L('Arroz', 0, 0.08, 'kg', 1.6)] },
        { nombre: 'Pollo Padre', categoria: 'Burritos', coste: 198, rinde: 1, precios: {}, lineas: [L('Tortilla 30 cm', 0, 1, 'ud', 0.32), L('Pollo', 0, 0.13, 'kg', 9.2)] }]; },
    async costesEscandallo() { return [{ nombre: 'Don Brasa', coste: 308 }, { nombre: 'Black Chancho', coste: 169 }, { nombre: 'Dona Dolores', coste: 191 }, { nombre: 'Pollo Padre', coste: 198 }]; },
    async pedidosEntre(local, desde, hasta) { return lee(K.pedidos, []).filter(p => p.local === local && p.creado >= desde && p.creado < hasta); },
    async ventasImportadasEntre() { return []; },
    async productosImportados() { return []; },
    async cuentasEntre(local, desde, hasta) { return lee(K.cuentas, []).filter(c => c.local === local && c.abierta >= desde && c.abierta < hasta); },
    async local(id) { return { ...LOCAL_DEMO, id, nombre: id === 'san-luis' ? 'Órale Padre San Luis' : LOCAL_DEMO.nombre, serie: id === 'san-luis' ? 'SLU' : 'TOM', ...(lee(K.locales, {})[id] || {}) }; },
    async agotados(local) { return new Set(lee(K.agotados, {})[local] || []); },
    async crearPedido({ local, nombre, tel, recogida, pago, notas, lineas, email }) {
      const loc = await this.local(local);
      if (!loc.acepta_pedidos) throw new Error('CERRADO: ahora mismo no estamos aceptando pedidos online');
      const carta = await this.carta(local);
      const snap = fotoLineas(carta, lineas, await this.agotados(local), partesMadrid(new Date(recogida)).dow);
      const todos = lee(K.pedidos, []);
      const dia = partesMadrid(new Date()).fecha;
      const numero = todos.filter(p => p.local === local && p.dia === dia).reduce((m, p) => Math.max(m, p.numero), 0) + 1;
      const ped = { id: uuid(), token: uuid(), local, numero, dia, canal: 'web', estado: pago === 'stripe' ? 'pendiente_pago' : 'nuevo',
        cliente_nombre: nombre, cliente_tel: tel, recogida: new Date(recogida).toISOString(), pago_metodo: pago,
        pagado: false, total: snap.reduce((s, l) => s + l.unitario * l.cantidad, 0), lineas: snap,
        notas: notas || null, creado: new Date().toISOString() };
      todos.push(ped); guarda(K.pedidos, todos); avisa();
      return { token: ped.token, numero, total: ped.total };
    },
    // En demo el "pago online" se da por hecho al momento.
    async iniciarPago(token) {
      const ps = lee(K.pedidos, []); const p = ps.find(x => x.token === token);
      if (p) { p.pagado = true; p.pago_metodo = 'stripe'; p.estado = 'nuevo'; guarda(K.pedidos, ps); avisa(); }
      return location.pathname + '?pedido=' + token + '&pago=ok&demo';
    },
    async localesConPedidos() { return [{ id: 'tomares', nombre: 'Órale Padre Tomares', acepta_pedidos: true, pago_online: true, pago_local: true, acepta_reservas: true }]; },
    async crearReserva(r) { const rs = lee('op-demo-reservas', []); const x = { ...r, id: uuid(), token: uuid(), telefono: r.tel, estado: 'confirmada', origen: r.origen || 'web', creado: new Date().toISOString(), fecha: new Date(r.fecha).toISOString(), personas: +r.personas }; rs.push(x); guarda('op-demo-reservas', rs); avisa(); return { token: x.token, id: x.id }; },
    async verReserva(token) { const r = lee('op-demo-reservas', []).find(x => x.token === token); return r ? { ...r, local: 'Órale Padre Tomares', cancelar_hasta: 60 } : null; },
    async horasReserva(local, dia, personas) {
      const L = await this.local(local); const c = L.reservas_config || {}; const esp = (lee('op-demo-especiales', {})[local] || {})[dia];
      if (esp && esp.cerrado) return [];
      const dow = ((new Date(dia + 'T12:00').getDay() + 6) % 7) + 1; const t = (esp && esp.turnos) || (c.turnos || {})[dow] || (L.horario || {})[dow] || [];
      const out = []; const rs = lee('op-demo-reservas', []).filter(r => r.local === local && r.estado !== 'cancelada');
      t.forEach(([a, b]) => { let [h, m] = a.split(':').map(Number); const [hf, mf] = b.split(':').map(Number);
        while (h * 60 + m <= hf * 60 + mf - ((c.turnos || {})[dow] ? 0 : 60)) { const f = new Date(`${dia}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
          if (f.getTime() > Date.now() + (c.antelacion || 60) * 60000) { const oc = rs.filter(r => Math.abs(new Date(r.fecha) - f) < (c.duracion || 90) * 60000).reduce((s, r) => s + r.personas, 0);
            out.push({ hora: f.toTimeString().slice(0, 5), fecha: f.toISOString(), libre: oc + (+personas || 2) <= (L.reservas_aforo || 40) }); }
          m += c.intervalo || 15; if (m >= 60) { h += Math.floor(m / 60); m %= 60; } } });
      return out;
    },
    async guardarConfigReservas(local, config, aforo, maxPersonas) { await this.guardarLocal(local, { reservas_config: config, reservas_aforo: aforo, reservas_max_personas: maxPersonas }); },
    async diasEspeciales(local) { return Object.entries(lee('op-demo-especiales', {})[local] || {}).map(([fecha, d]) => ({ fecha, ...d })).sort((a, b) => a.fecha.localeCompare(b.fecha)); },
    async guardarDiaEspecial(local, d) { const e = lee('op-demo-especiales', {}); e[local] = e[local] || {}; if (d.borrar) delete e[local][d.fecha]; else e[local][d.fecha] = { cerrado: !!d.cerrado, turnos: d.turnos || null, aforo: d.aforo || null, nota: d.nota || null }; guarda('op-demo-especiales', e); },
    async cancelarReserva(token) { const rs = lee('op-demo-reservas', []); const r = rs.find(x => x.token === token); if (r) r.estado = 'cancelada'; guarda('op-demo-reservas', rs); avisa(); },
    async reservasEntre(local, desde, hasta) { return lee('op-demo-reservas', []).filter(r => r.local === local && r.fecha >= desde && r.fecha < hasta); },
    async actualizarReserva(id, cambios) { const rs = lee('op-demo-reservas', []); Object.assign(rs.find(x => x.id === id) || {}, cambios); guarda('op-demo-reservas', rs); avisa(); },
    async listarClientes() {
      const ps = lee(K.pedidos, []).filter(p => p.canal === 'web'); const m = new Map();
      ps.forEach(p => { const c = m.get(p.cliente_tel) || { telefono: p.cliente_tel, nombre: p.cliente_nombre, email: null, notas: null, pedidos: 0, gastado: 0, ultimo: p.creado, locales: [p.local], reservas: 0, no_shows: 0 }; c.pedidos++; c.gastado += p.total; m.set(p.cliente_tel, c); });
      lee('op-demo-reservas', []).forEach(r => { const c = m.get(r.telefono) || { telefono: r.telefono, nombre: r.nombre, email: r.email, notas: null, pedidos: 0, gastado: 0, ultimo: r.fecha, locales: [r.local], reservas: 0, no_shows: 0 }; c.reservas++; m.set(r.telefono, c); });
      return [...m.values()];
    },
    async historialCliente(tel) { return { pedidos: lee(K.pedidos, []).filter(p => p.cliente_tel === tel), reservas: lee('op-demo-reservas', []).filter(r => r.telefono === tel) }; },
    async actualizarCliente() {},
    async estadoPedido(token) {
      const p = lee(K.pedidos, []).find(x => x.token === token); if (!p) return null;
      const r = lee('op-demo-resenas', []).find(x => x.pedido_id === p.id);
      return { ...p, nombre: p.cliente_nombre, local: LOCAL_DEMO.nombre, local_id: p.local, mi_nota: r ? r.nota : null, telefono: LOCAL_DEMO.telefono, direccion: LOCAL_DEMO.direccion };
    },
    seguirPedido(token, cb) { const f = async () => cb(await this.estadoPedido(token)); oyentes.add(f); return () => oyentes.delete(f); },
    // ── cocina ──
    async sesion() { return { email: 'demo@oralepadre.com', locales: ['tomares', 'san-luis'], roles: { tomares: 'encargado', 'san-luis': 'encargado' } }; },
    async entrar() { return this.sesion(); },
    async entrarCamarero(usuario, pin) {
      const e = lee('op-demo-equipo', []).find(x => x.activo !== false && x.id === String(usuario).trim().toLowerCase() && x.pin === pin);
      if (!e) throw new Error('PIN: Usuario o PIN incorrectos.');
      const t = lee('op-demo-turno', {}); e.locales.forEach(l => { t[l] = e.id; }); guarda('op-demo-turno', t);
      return { ...(await this.sesion()), persona: { id: e.id, nombre: e.nombre, rol: e.rol } };
    },
    async enlaceEmail() { throw new Error('DEMO: en modo demo no hace falta entrar'); },
    async cambiarPassword() { throw new Error('DEMO: en modo demo no hay contraseñas'); },
    async salir() {},
    async pedidosDelDia(local) {
      const dia = partesMadrid(new Date()).fecha, desde = partesMadrid(new Date(Date.now() - 2 * 864e5)).fecha;
      return lee(K.pedidos, []).filter(p => p.local === local && (p.dia === dia || (p.dia >= desde && p.canal !== 'sala' && PENDIENTES.includes(p.estado))))
        .sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.numero - b.numero));
    },
    async actualizarPedido(id, cambios) {
      const todos = lee(K.pedidos, []); const p = todos.find(x => x.id === id); Object.assign(p, cambios);
      guarda(K.pedidos, todos); avisa();
    },
    async actualizarLocal(id, cambios) { const l = lee(K.locales, {}); l[id] = { ...(l[id] || {}), ...cambios }; guarda(K.locales, l); avisa(); },
    async marcarAgotado(local, productoId, agotado) {
      const a = lee(K.agotados, {}); const s = new Set(a[local] || []);
      agotado ? s.add(productoId) : s.delete(productoId); a[local] = [...s]; guarda(K.agotados, a); avisa();
    },
    escuchar(local, cb) { oyentes.add(cb); return () => oyentes.delete(cb); },
    // ── sala ──
    async mesas(local) {
      const guardadas = lee(K.mesas, {})[local];
      if (guardadas) return guardadas;
      // Mismo plano de partida que 04-plano.sql
      const m = (o) => ({ local, tipo: 'mesa', rotacion: 0, ...o });
      return [...Array(10)].map((_, i) => m({ id: 'm' + (i + 1), nombre: 'Mesa ' + (i + 1), zona: 'Sala', orden: i + 1, forma: 'cuadrada',
          x: 80 + (i % 5) * 170, y: 90 + Math.floor(i / 5) * 200, ancho: 100, alto: 100, plazas: 4 }))
        .concat([...Array(6)].map((_, i) => m({ id: 't' + (i + 1), nombre: 'Terraza ' + (i + 1), zona: 'Terraza', orden: 101 + i, forma: 'redonda',
          x: 90 + (i % 3) * 280, y: 120 + Math.floor(i / 3) * 240, ancho: 100, alto: 100, plazas: 4 })))
        .concat([m({ id: 'barra', nombre: 'Barra', zona: 'Barra', orden: 200, tipo: 'deco', forma: 'barra', x: 150, y: 120, ancho: 700, alto: 70 })])
        .concat([...Array(6)].map((_, i) => m({ id: 'b' + (i + 1), nombre: 'Taburete ' + (i + 1), zona: 'Barra', orden: 201 + i, forma: 'taburete',
          x: 105 + (i + 1) * 105, y: 240, ancho: 60, alto: 60, plazas: 1 })));
    },
    async guardarPlano(local, elementos) {
      const abiertas = (await this.cuentasAbiertas(local)).filter(c => c.mesa_id);
      if (abiertas.some(c => !elementos.some(e => e.id === c.mesa_id))) throw new Error('PLANO: no puedes quitar una mesa con la cuenta abierta');
      const t = lee(K.mesas, {}); t[local] = elementos.map(e => ({ ...e, local })); guarda(K.mesas, t);
      const cs = lee(K.cuentas, []); cs.forEach(c => { const e = elementos.find(x => x.id === c.mesa_id); if (c.estado === 'abierta' && e) c.nombre = e.nombre; });
      guarda(K.cuentas, cs); avisa(); return elementos.length;
    },
    async cuentasAbiertas(local) { return lee(K.cuentas, []).filter(c => c.local === local && c.estado === 'abierta'); },
    async abrirCuenta({ local, mesa_id, nombre, para_llevar, comensales }) {
      const cs = lee(K.cuentas, []);
      if (mesa_id && cs.some(c => c.local === local && c.mesa_id === mesa_id && c.estado === 'abierta')) throw new Error('MESA: esa mesa ya tiene una cuenta abierta');
      const mesa = mesa_id && (await this.mesas(local)).find(m => m.id === mesa_id);
      const n = cs.filter(c => c.local === local && !c.mesa_id && partesMadrid(new Date(c.abierta)).fecha === partesMadrid(new Date()).fecha).length + 1;
      const c = { id: uuid(), local, mesa_id: mesa_id || null, nombre: (nombre || '').trim() || (mesa ? mesa.nombre : (para_llevar ? 'Llevar ' : 'Barra ') + n),
        para_llevar: !!para_llevar, comensales: comensales || null, estado: 'abierta', abierta: new Date().toISOString() };
      cs.push(c); guarda(K.cuentas, cs); avisa(); return c;
    },
    async enviarComanda(cuentaId, lineas, notas) {
      const c = lee(K.cuentas, []).find(x => x.id === cuentaId);
      if (!c || c.estado !== 'abierta') throw new Error('CUENTA: la cuenta ya está cerrada');
      const snap = fotoLineas(await this.carta(c.local), lineas, await this.agotados(c.local), partesMadrid(new Date()).dow, c.para_llevar);
      const todos = lee(K.pedidos, []); const dia = partesMadrid(new Date()).fecha;
      const numero = todos.filter(p => p.local === c.local && p.dia === dia).reduce((m, p) => Math.max(m, p.numero), 0) + 1;
      const ped = { id: uuid(), token: uuid(), local: c.local, numero, dia, canal: 'sala', cuenta_id: c.id, mesa: c.nombre,
        estado: 'nuevo', cliente_nombre: c.nombre, recogida: new Date().toISOString(), pago_metodo: 'local', pagado: false,
        total: snap.reduce((s, l) => s + l.unitario * l.cantidad, 0), lineas: snap, notas: notas || null, creado: new Date().toISOString() };
      todos.push(ped); guarda(K.pedidos, todos); avisa();
      return { pedido: ped.id, numero, total: ped.total };
    },
    async enviarComandaEspera(cuentaId, lineas, notas) {
      const r = await this.enviarComanda(cuentaId, lineas, notas);
      const todos = lee(K.pedidos, []); todos.find(x => x.id === r.pedido).en_espera = true; guarda(K.pedidos, todos); avisa(); return r;
    },
    async marcharPedido(id) { await this.actualizarPedido(id, { en_espera: false, marchado: new Date().toISOString() }); },
    async pedidosDeCuenta(cuentaId) { return lee(K.pedidos, []).filter(p => p.cuenta_id === cuentaId); },
    async moverCuenta(cuentaId, mesaId) {
      const cs = lee(K.cuentas, []); const c = cs.find(x => x.id === cuentaId);
      if (cs.some(x => x.local === c.local && x.mesa_id === mesaId && x.estado === 'abierta')) throw new Error('MESA: esa mesa ya está ocupada');
      const m = (await this.mesas(c.local)).find(x => x.id === mesaId);
      c.mesa_id = mesaId; c.nombre = m.nombre; guarda(K.cuentas, cs);
      const ps = lee(K.pedidos, []); ps.filter(p => p.cuenta_id === cuentaId).forEach(p => { p.mesa = m.nombre; p.cliente_nombre = m.nombre; });
      guarda(K.pedidos, ps); avisa();
    },
    async pasarLineas(origen, destino, items) {
      const cs = lee(K.cuentas, []); const o = cs.find(c => c.id === origen), d = cs.find(c => c.id === destino);
      if (!o || !d || o.id === d.id) throw new Error('CUENTA: elige otra cuenta');
      if (o.estado !== 'abierta' || d.estado !== 'abierta') throw new Error('CUENTA: las dos cuentas tienen que estar abiertas');
      if (!!o.para_llevar !== !!d.para_llevar) throw new Error('CUENTA: no se pueden mezclar productos de sala y para llevar');
      const ps = lee(K.pedidos, []); const mov = new Map(); let n = 0, imp = 0;
      items.slice().sort((a, b) => b.indice - a.indice).forEach(it => {
        const p = ps.find(x => x.id === it.pedido && x.cuenta_id === origen && x.estado !== 'cancelado'); const l = p && p.lineas[it.indice];
        if (!l) throw new Error('CUENTA: producto no encontrado en esta cuenta');
        const pend = l.cantidad - (l.pagadas || 0); if (it.cantidad < 1 || it.cantidad > pend) throw new Error(`CUENTA: de "${l.nombre}" sólo quedan ${pend} sin cobrar`);
        if (!mov.has(p.id)) mov.set(p.id, { estado: p.estado, lineas: [] });
        const { pagadas, ...limpia } = l; mov.get(p.id).lineas.unshift({ ...limpia, cantidad: it.cantidad });
        if (it.cantidad === l.cantidad) p.lineas.splice(it.indice, 1); else l.cantidad -= it.cantidad;
        p.total = p.lineas.reduce((s2, x) => s2 + x.unitario * x.cantidad, 0);
        if (!p.lineas.length) { p.estado = 'cancelado'; p.motivo_cancel = 'Pasado a otra cuenta: ' + d.nombre; }
        n += it.cantidad; imp += l.unitario * it.cantidad;
      });
      const dia = partesMadrid(new Date()).fecha;
      mov.forEach((m, pid) => { const src = ps.find(x => x.id === pid);
        const numero = ps.filter(p => p.local === d.local && p.dia === dia).reduce((mx, p) => Math.max(mx, p.numero), 0) + 1;
        ps.push({ ...src, id: uuid(), token: uuid(), numero, dia, cuenta_id: d.id, mesa: d.nombre, cliente_nombre: d.nombre, estado: m.estado, anuladas: [],
          motivo_cancel: null, lineas: m.lineas, total: m.lineas.reduce((s2, x) => s2 + x.unitario * x.cantidad, 0),
          notas: `Viene de ${o.nombre} (comanda #${src.numero})` + (src.notas ? ' · ' + src.notas : '') }); });
      guarda(K.pedidos, ps); avisa(); return { unidades: n, importe: imp };
    },
    async unirMesas(cuenta, ids) { const cs = lee(K.cuentas, []); const c = cs.find(x => x.id === cuenta); if (!c) throw new Error('PERMISO: cuenta no encontrada');
      const otra = cs.find(x => x.id !== cuenta && x.estado === 'abierta' && ids.some(id => x.mesa_id === id || (x.mesas_extra || []).includes(id)));
      if (otra) throw new Error('MESA: ' + otra.nombre + ' ya tiene otra cuenta abierta (júntalas primero)');
      c.mesas_extra = [...new Set(ids.filter(id => id !== c.mesa_id))]; guarda(K.cuentas, cs); avisa(); return c; },
    async juntarCuentas(origen, destino) {
      const items = lee(K.pedidos, []).filter(p => p.cuenta_id === origen && p.estado !== 'cancelado')
        .flatMap(p => p.lineas.map((l, i) => ({ pedido: p.id, indice: i, cantidad: l.cantidad - (l.pagadas || 0) }))).filter(x => x.cantidad > 0);
      const r = items.length ? await this.pasarLineas(origen, destino, items) : { unidades: 0, importe: 0 };
      const cs = lee(K.cuentas, []); const o = cs.find(c => c.id === origen), d = cs.find(c => c.id === destino);
      const cobrado = lee(K.tickets, []).some(t => t.cuenta_id === origen);
      o.estado = cobrado ? 'cobrada' : 'anulada'; o.cerrada = new Date().toISOString(); if (!cobrado) o.motivo_anulacion = 'Juntada con ' + d.nombre;
      guarda(K.cuentas, cs); avisa(); return r;
    },
    async ponerComensales(cuentaId, n) { const cs = lee(K.cuentas, []); const c = cs.find(x => x.id === cuentaId); c.comensales = n || null; guarda(K.cuentas, cs); avisa(); },
    async descontarLinea(pedidoId, indice, cantidad, pct) {
      const ps = lee(K.pedidos, []); const p = ps.find(x => x.id === pedidoId); const l = p.lineas[indice];
      const pend = l.cantidad - (l.pagadas || 0); if (pend < 1) throw new Error('LINEA: ese producto ya está cobrado');
      const q = Math.max(1, Math.min(cantidad || pend, pend)); const orig = l.unitario_original ?? l.unitario;
      if (!pct && l.unitario_original == null) throw new Error('DESCUENTO: ese producto no tiene descuento');
      const { pagadas, unitario_original, dto, dto_motivo, ...base } = l;
      const nueva = { ...base, cantidad: q, unitario: Math.round(orig * (100 - pct) / 100), ...(pct ? { unitario_original: orig, dto: pct } : {}) };
      if (q === l.cantidad) p.lineas[indice] = nueva; else { l.cantidad -= q; p.lineas.push(nueva); }
      p.total = p.lineas.reduce((s2, x) => s2 + x.unitario * x.cantidad, 0); guarda(K.pedidos, ps); avisa(); return { total: p.total };
    },
    async atenderMesa(local, mesaId) { const t = lee(K.mesas, {}); const ms = t[local] || await this.mesas(local); const m = ms.find(x => x.id === mesaId); if (m) m.aviso = null; t[local] = ms; guarda(K.mesas, t); avisa(); },
    async guardarQrLocal(local, activo) { const l = lee(K.locales, {}); l[local] = { ...(l[local] || {}), qr_pedidos: !!activo }; guarda(K.locales, l); avisa(); },
    async nuevoQrMesa(local, mesaId) { const t = lee(K.mesas, {}); const ms = t[local] || await this.mesas(local); const m = ms.find(x => x.id === mesaId); m.qr_token = uuid().replace(/-/g, '').slice(0, 12); t[local] = ms; guarda(K.mesas, t); return m.qr_token; },
    // ── QR de mesa (demo: el código de la mesa es "demo") ──
    async _mesaDemo(local, mesaId, token) { const m = (await this.mesas(local)).find(x => x.id === mesaId && x.tipo !== 'deco'); if (!m || (token !== 'demo' && token !== m.qr_token)) throw new Error('QR: este código ya no vale. Pide ayuda al camarero.'); return m; },
    async mesaQR(local, mesaId, token) {
      const m = await this._mesaDemo(local, mesaId, token); const loc = await this.local(local);
      const c = lee(K.cuentas, []).find(x => x.local === local && x.mesa_id === mesaId && x.estado === 'abierta');
      const ps = c ? lee(K.pedidos, []).filter(p => p.cuenta_id === c.id && p.estado !== 'cancelado').sort((a, b) => a.numero - b.numero) : [];
      return { local, local_nombre: loc.nombre, mesa: m.nombre, pedidos: loc.qr_pedidos !== false, pago_online: !!loc.pago_online, aviso: m.aviso || null,
        cuenta: c ? { abierta: c.abierta, comandas: ps.map(p => ({ numero: p.numero, estado: p.estado, creado: p.creado })),
          lineas: ps.flatMap(p => p.lineas.filter(l => l.cantidad > (l.pagadas || 0)).map(({ pagadas, ...l }) => ({ ...l, cantidad: l.cantidad - (pagadas || 0) }))) } : null };
    },
    async pedirEnMesa(local, mesaId, token, lineas, notas, nombre) {
      const m = await this._mesaDemo(local, mesaId, token);
      let c = lee(K.cuentas, []).find(x => x.local === local && x.mesa_id === mesaId && x.estado === 'abierta');
      if (!c) c = await this.abrirCuenta({ local, mesa_id: mesaId });
      const r = await this.enviarComanda(c.id, lineas, '📱 Pedido desde el móvil' + (notas ? ' · ' + notas : ''));
      const ps = lee(K.pedidos, []); const p = ps.find(x => x.id === r.pedido); p.persona = 'Cliente (QR)'; if (nombre) p.cliente_nombre = nombre; guarda(K.pedidos, ps); avisa();
      return { numero: r.numero, total: r.total, mesa: m.nombre };
    },
    async avisarMesa(local, mesaId, token, tipo) { await this._mesaDemo(local, mesaId, token); const t = lee(K.mesas, {}); const ms = t[local] || await this.mesas(local);
      ms.find(x => x.id === mesaId).aviso = { tipo, cuando: new Date().toISOString() }; t[local] = ms; guarda(K.mesas, t); avisa(); },
    async prepararPagoMesa() { throw new Error('DEMO: en modo demo no se paga con tarjeta; el camarero cobra en el TPV'); },
    async estadoPagoMesa() { return null; },
    async iniciarPago() { throw new Error('DEMO: en modo demo no hay pago online'); },
    async recuperarPassword() { throw new Error('DEMO: en modo demo no hay contraseñas'); },
    async cambiarClaveDe() { throw new Error('DEMO: en modo demo no hay contraseñas'); },
    async anularLinea(pedidoId, indice, cantidad, motivo) {
      const ps = lee(K.pedidos, []); const p = ps.find(x => x.id === pedidoId); const l = p.lineas[indice];
      const q = Math.min(cantidad || 1, l.cantidad); p.anuladas = [...(p.anuladas || []), { ...l, cantidad: q, motivo }];
      if (q === l.cantidad) p.lineas.splice(indice, 1); else l.cantidad -= q;
      p.total = p.lineas.reduce((s2, x) => s2 + x.unitario * x.cantidad, 0); if (!p.lineas.length) p.estado = 'cancelado';
      guarda(K.pedidos, ps); avisa(); return { total: p.total };
    },
    async apuntarPinFallido() {}, async fijarPin() {}, async registrarPrecuenta() {},
    async resumenCaja(local) {
      const ts = lee(K.tickets, []).filter(t => t.local === local); const s = m => ts.filter(t => t.metodo === m).reduce((a, t) => a + t.total, 0);
      const pr = m => ts.filter(t => t.metodo === m).reduce((a, t) => a + (t.propina || 0), 0);
      return { desde: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(), fondo_inicial: 0, efectivo: s('efectivo'), tarjeta: s('tarjeta'), online: s('stripe'),
        propinas_efectivo: pr('efectivo'), propinas_tarjeta: pr('tarjeta'), propinas_online: pr('stripe'),
        invitaciones: ts.filter(t => t.metodo === 'invitacion').length, descuentos: ts.reduce((a, t) => a + (t.descuento || 0), 0), tickets: ts.length,
        anulaciones: 0, importe_anulado: 0, cuentas_abiertas: lee(K.cuentas, []).filter(c => c.local === local && c.estado === 'abierta').length,
        ...(() => { const ms = lee('op-demo-movcaja', []).filter(m => m.local === local); const s2 = t => ms.filter(m => m.tipo === t).reduce((a, m) => a + m.importe, 0); return { entradas: s2('entrada'), salidas: s2('salida') }; })() };
    },
    async cerrarCaja(local, contado, retirado, notas) { const r = await this.resumenCaja(local); guarda('op-demo-movcaja', lee('op-demo-movcaja', []).filter(m => m.local !== local));
      const z = { ...r, efectivo_contado: contado, retirado, notas, hasta: new Date().toISOString(), descuadre: contado - r.fondo_inicial - r.efectivo - r.propinas_efectivo - r.entradas + r.salidas, fondo_siguiente: contado - retirado, cierra_nombre: 'Demo (encargado)' };
      guarda('op-demo-ultcierre', { [local]: z }); return z; },
    async ultimoCierre(local) { return (lee('op-demo-ultcierre', {}) || {})[local] || null; },
    async movimientosCaja(local) { return lee('op-demo-movcaja', []).filter(m => m.local === local); },
    async movimientoCaja(local, tipo, importe, motivo) { const m = { id: String(Date.now()), local, tipo, importe, motivo, cuando: new Date().toISOString(), persona: 'demo' }; guarda('op-demo-movcaja', [...lee('op-demo-movcaja', []), m]); return m; },
    async auditoria() { return []; }, async cierres() { return []; },
    // Reseñas e informes (demo: en este navegador)
    async ticketParaValorar(id) { const t = lee(K.tickets, []).find(x => x.id === id); if (!t) return null;
      const r = lee('op-demo-resenas', []).find(x => x.ticket_id === id);
      return { local: t.local, ticket: t.serie + '-' + String(t.numero).padStart(6, '0'), fecha: t.fecha, total: t.total, mi_nota: r ? r.nota : null }; },
    async googleFichas() { return lee('op-demo-gfichas', {}); },
    // Equipo con PIN (demo: PIN en claro en este navegador)
    async turnoActual(local) { const eq = lee('op-demo-equipo', []).filter(e => e.activo !== false && e.locales.includes(local) && e.pin);
      if (!eq.length) return { sin_equipo: true }; const t = lee('op-demo-turno', {})[local]; const e = t && eq.find(x => x.id === t); return e ? { id: e.id, nombre: e.nombre, rol: e.rol } : null; },
    async entrarPin(local, pin) { const e = lee('op-demo-equipo', []).find(x => x.activo !== false && x.locales.includes(local) && x.pin === pin); if (!e) return null;
      const t = lee('op-demo-turno', {}); t[local] = e.id; guarda('op-demo-turno', t); return { id: e.id, nombre: e.nombre, rol: e.rol }; },
    async salirTurno(local) { const t = lee('op-demo-turno', {}); delete t[local]; guarda('op-demo-turno', t); },
    async equipo() { return lee('op-demo-equipo', []).map(e => ({ ...e, pin: undefined, tiene_pin: !!e.pin, activo: e.activo !== false, con_usuario: false })); },
    async guardarEquipo(filas) { const eq = lee('op-demo-equipo', []);
      filas.forEach(f => { const i = eq.findIndex(e => e.id === f.id); const n = { ...(eq[i] || {}), ...f, pin: f.pin || (eq[i] || {}).pin }; if (i >= 0) eq[i] = n; else eq.push(n); });
      guarda('op-demo-equipo', eq); return { guardados: filas.length }; },
    async googleResenas(local) { return lee('op-demo-gresenas', []).filter(r => !local || r.local === local); },
    async guardarGoogle(fichas, resenas) {
      const f = lee('op-demo-gfichas', {}); (fichas || []).forEach(x => { f[x.local] = { ...x, actualizado: new Date().toISOString(), historial: [] }; }); guarda('op-demo-gfichas', f);
      const rs = lee('op-demo-gresenas', []).filter(r => !(resenas || []).some(n => n.id === r.id)); guarda('op-demo-gresenas', rs.concat(resenas || []));
      return { fichas: (fichas || []).length, resenas: (resenas || []).length };
    },
    async dejarResena({ local, nota, comentario, nombre, contacto, pedido, ticket, origen }) {
      if (!(nota >= 1 && nota <= 5)) throw new Error('DATOS: elige de 1 a 5 estrellas');
      let ped = null, tk = null; if (pedido) { ped = lee(K.pedidos, []).find(p => p.token === pedido); if (!ped) throw new Error('DATOS: no encontramos ese pedido'); local = ped.local; }
      if (ticket) { tk = lee(K.tickets, []).find(t => t.id === ticket); if (!tk) throw new Error('DATOS: no encontramos ese ticket'); local = tk.local; }
      if (!local) throw new Error('DATOS: elige el local');
      const rs = lee('op-demo-resenas', []).filter(r => !(ped && r.pedido_id === ped.id) && !(tk && r.ticket_id === tk.id));
      rs.push({ id: uuid(), local, creada: new Date().toISOString(), nota, comentario: comentario || null, nombre: nombre || (ped && ped.cliente_nombre) || null,
        contacto: contacto || null, pedido_id: ped ? ped.id : null, pedido_numero: ped ? ped.numero : null, ticket_id: tk ? tk.id : null, ticket: tk,
        importe: tk ? tk.total : ped ? ped.total : null, origen: origen || 'web', estado: 'nueva' });
      guarda('op-demo-resenas', rs); avisa();
      return { ok: true, local, enlace: lee('op-demo-enlaces', {})[local] || null };
    },
    async resenas(local, desde, hasta) { return lee('op-demo-resenas', []).filter(r => (!local || r.local === local) && r.creada >= desde && r.creada < hasta).sort((a, b) => b.creada.localeCompare(a.creada)); },
    async gestionarResena(id, estado, nota) { const rs = lee('op-demo-resenas', []); const r = rs.find(x => x.id === id); Object.assign(r, { estado, nota_interna: nota || r.nota_interna, gestionada: new Date().toISOString(), gestionada_email: 'demo@oralepadre.com' }); guarda('op-demo-resenas', rs); },
    async enlacesResenas() { return lee('op-demo-enlaces', {}); },
    async guardarEnlaceResenas(local, url) { const e = lee('op-demo-enlaces', {}); if (url) e[local] = url; else delete e[local]; guarda('op-demo-enlaces', e); },
    async informeEmpleados(local, desde, hasta) {
      const m = {}; lee(K.tickets, []).filter(t => (!local || t.local === local) && t.fecha >= desde && t.fecha < hasta).forEach(t => {
        const k = t.local + '|' + (t.pedido_id && t.metodo === 'stripe' ? 'web (pago online)' : 'demo@oralepadre.com');
        const x = m[k] = m[k] || { local: t.local, email: k.split('|')[1], tickets: 0, total: 0, efectivo: 0, tarjeta: 0, descuentos: 0 };
        x.tickets++; x.total += t.total; if (t.metodo === 'efectivo') x.efectivo += t.total; if (t.metodo === 'tarjeta' || t.metodo === 'stripe') x.tarjeta += t.total; x.descuentos += t.descuento || 0;
      });
      return Object.values(m).sort((a, b) => b.total - a.total);
    },
    async clienteActual() { return null; }, async pedirCodigo() { throw new Error('DEMO: en modo demo no hay cuentas'); },
    async cerrarPlataforma(cuentaId, plataforma) {
      const cs = lee(K.cuentas, []); const c = cs.find(x => x.id === cuentaId);
      Object.assign(c, { estado: 'plataforma', cerrada: new Date().toISOString() }); guarda(K.cuentas, cs); avisa();
    },
    async anularCuenta(cuentaId, motivo) {
      const cs = lee(K.cuentas, []); const c = cs.find(x => x.id === cuentaId);
      Object.assign(c, { estado: 'anulada', cerrada: new Date().toISOString(), motivo_anulacion: motivo }); guarda(K.cuentas, cs);
      const ps = lee(K.pedidos, []); ps.filter(p => p.cuenta_id === cuentaId && p.estado !== 'cancelado')
        .forEach(p => { p.estado = 'cancelado'; p.motivo_cancel = 'Cuenta anulada: ' + motivo; });
      guarda(K.pedidos, ps); avisa();
    },
    async cobrar({ cuenta, pedido, metodo, entregado, promocion, nota, items, propina, _lineas, _ultima }) {
      const ps = lee(K.pedidos, []); const cs = lee(K.cuentas, []);
      let lineas, localId;
      const vivos = () => ps.filter(p => p.cuenta_id === cuenta && p.estado !== 'cancelado').sort((a, b) => a.numero - b.numero);
      if (cuenta) {
        const c = cs.find(x => x.id === cuenta); if (!c || c.estado !== 'abierta') throw new Error('COBRO: la cuenta no está abierta');
        localId = c.local;
        if (c.partes_pagadas > 0 && !_lineas) throw new Error('COBRO: esta mesa se está pagando a partes iguales; cobra la parte siguiente');
        if (_lineas) { lineas = _lineas; if (_ultima) vivos().forEach(p => p.lineas.forEach(l => { l.pagadas = l.cantidad; })); }
        else if (items) {
          lineas = items.map(it => { const p = ps.find(x => x.id === it.pedido); const l = p.lineas[it.indice];
            if (it.cantidad > l.cantidad - (l.pagadas || 0)) throw new Error('COBRO: de "' + l.nombre + '" ya no quedan tantos por cobrar');
            l.pagadas = (l.pagadas || 0) + it.cantidad; const { pagadas, ...resto } = l; return { ...resto, cantidad: it.cantidad }; });
        } else {
          lineas = vivos().flatMap(p => p.lineas).filter(l => l.cantidad > (l.pagadas || 0)).map(({ pagadas, ...l }) => ({ ...l, cantidad: l.cantidad - (pagadas || 0) }));
          vivos().forEach(p => p.lineas.forEach(l => { l.pagadas = l.cantidad; }));
        }
      } else {
        const p = ps.find(x => x.id === pedido); if (!p || p.pagado) throw new Error('COBRO: el pedido ya está cobrado');
        localId = p.local; lineas = p.lineas;
      }
      if (!lineas.length) throw new Error('COBRO: no hay nada que cobrar');
      let promo = null;
      if (promocion) {
        promo = (await this.promociones(localId)).find(x => x.id === promocion && x.activa);
        if (!promo) throw new Error('PROMO: la promoción no existe o no está activa');
        if (promo.requiere_nota && (nota || '').trim().length < 2) throw new Error(`PROMO: "${promo.nombre}" necesita una nota (por ejemplo, el nombre)`);
        if (!descuentoPromo(promo, lineas)) throw new Error(`PROMO: "${promo.nombre}" no se aplica a esta cuenta`);
      }
      const r = calculaTicket(lineas, promo);
      if (r.total === 0) { metodo = 'invitacion'; propina = 0; }
      propina = propina || 0;
      if (propina < 0 || propina > Math.min(20000, r.total)) throw new Error('PROPINA: la propina no puede pasar del total ni de 200 €');
      if (metodo === 'efectivo' && (entregado ?? r.total + propina) < r.total + propina) throw new Error('COBRO: el efectivo entregado no llega al total');
      const loc = await this.local(localId); const fecha = new Date();
      const serie = loc.serie + String(partesMadrid(fecha).y).slice(2);
      const ts = lee(K.tickets, []); const prev = ts.filter(t => t.serie === serie).sort((a, b) => b.numero - a.numero)[0];
      const numero = (prev ? prev.numero : 0) + 1;
      const hash = await sha256([loc.cif, serie + '-' + numero, fecha.toISOString().slice(0, 19) + 'Z', r.total, prev ? prev.hash : ''].join('|'));
      const t = { id: uuid(), local: localId, serie, numero, fecha: fecha.toISOString(), cuenta_id: cuenta || null, pedido_id: pedido || null,
        emisor: { razon_social: loc.razon_social, cif: loc.cif, direccion: loc.direccion_fiscal, local: loc.nombre, direccion_local: loc.direccion },
        lineas, bruto: r.bruto, descuento: r.descuento,
        promocion: promo ? { id: promo.id, codigo: promo.codigo, nombre: promo.nombre, tipo: promo.tipo, valor: promo.valor, nota: (nota || '').trim() || null } : null,
        total: r.total, desglose_iva: r.desglose, metodo,
        entregado: metodo === 'efectivo' ? (entregado ?? r.total + propina) : null, cambio: metodo === 'efectivo' ? (entregado ?? r.total + propina) - r.total - propina : null, propina,
        hash_anterior: prev ? prev.hash : null, hash, verifactu_estado: 'pendiente' };
      ts.push(t); guarda(K.tickets, ts);
      if (cuenta && vivos().some(p => p.lineas.some(l => l.cantidad > (l.pagadas || 0)))) { /* cobro parcial: la mesa sigue abierta */ }
      else if (cuenta) {
        const c = cs.find(x => x.id === cuenta); c.estado = 'cobrada'; c.cerrada = fecha.toISOString(); guarda(K.cuentas, cs);
        ps.filter(p => p.cuenta_id === cuenta && p.estado !== 'cancelado').forEach(p => { p.pagado = true; p.pago_metodo = metodo; });
      } else { const p = ps.find(x => x.id === pedido); p.pagado = true; p.pago_metodo = metodo; }
      guarda(K.pedidos, ps); avisa(); return t;
    },
    async cobrarParteIgual({ cuenta, partes, metodo, entregado, propina }) {
      const c = lee(K.cuentas, []).find(x => x.id === cuenta);
      if (!c || c.estado !== 'abierta') throw new Error('COBRO: la cuenta no está abierta');
      if (c.partes_pagadas > 0 && c.partes !== partes) throw new Error(`COBRO: esta mesa ya se está pagando en ${c.partes} partes (van ${c.partes_pagadas} pagadas)`);
      const P = c.partes_pagadas ? c.partes : partes, n = (c.partes_pagadas || 0) + 1, rest = P - (c.partes_pagadas || 0);
      const { lineas, cobrado } = lineasParteIgual(lee(K.pedidos, []).filter(p => p.cuenta_id === cuenta && p.estado !== 'cancelado'), c, P);
      const t = await this.cobrar({ cuenta, metodo, entregado, propina, _lineas: lineas, _ultima: rest === 1 });
      const cs = lee(K.cuentas, []); Object.assign(cs.find(x => x.id === cuenta), { partes: P, partes_pagadas: n, partes_cobrado: cobrado }); guarda(K.cuentas, cs); avisa();
      return t;
    },
    async ticketsDelDia(local) {
      const hoy = partesMadrid(new Date()).fecha;
      return lee(K.tickets, []).filter(t => t.local === local && partesMadrid(new Date(t.fecha)).fecha === hoy);
    },
    borrarDemo() { Object.values(K).forEach(k => localStorage.removeItem(k)); avisa(); },
  };

  /* ══ Modo Supabase ════════════════════════════════════════ */
  let sb = null;
  function cliente() {
    if (!sb) {
      if (!window.supabase) throw new Error('Falta supabase-js');
      sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
    }
    return sb;
  }
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  // Supabase devuelve como mucho 1000 filas por consulta: se pide por tramos hasta tenerlo todo.
  const todas = async hacer => { let out = [], i = 0; for (;;) { const r = ok(await hacer().range(i, i + 999)) || []; out = out.concat(r); if (r.length < 1000) return out; i += 1000; } };
  // Sin local = todos los que la base deje ver a quien ha entrado (lo usa la caché del Admin para no preguntar local a local).
  const deLocal = (q, local) => local ? q.eq('local', local) : q;
  // Día (AAAA-MM-DD) en hora de Madrid de un instante ISO; si ya es una fecha, se deja.
  const diaMadrid = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Date(v).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

  const real = {
    modo: 'supabase',
    async carta(local) { return ok(await cliente().from('cartas').select('datos').eq('local', local).single()).datos; },
    async local(id) { return ok(await cliente().from('locales').select('*').eq('id', id).single()); },
    async agotados(local) { return new Set(ok(await cliente().from('agotados').select('producto_id').eq('local', local)).map(r => r.producto_id)); },
    async crearPedido({ local, nombre, tel, recogida, pago, notas, lineas, email, marketing }) {
      return ok(await cliente().rpc('crear_pedido', { p_local: local, p_nombre: nombre, p_tel: tel,
        p_recogida: new Date(recogida).toISOString(), p_pago: pago, p_notas: notas || '', p_lineas: lineas, p_email: email || null,
        p_marketing: !!marketing }));
    },
    // ── Cuenta de cliente (opcional): se entra con un código que llega al email ──
    async clienteActual() { const { data } = await cliente().auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
    async pedirCodigo(email) { ok(await cliente().auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.href.split('#')[0] } })); },
    async verificarCodigo(email, codigo) { ok(await cliente().auth.verifyOtp({ email, token: codigo, type: 'email' })); },
    async miCuenta() { return ok(await cliente().rpc('mi_cuenta')); },
    async guardarMiCuenta({ nombre, tel, marketing }) { ok(await cliente().rpc('guardar_mi_cuenta', { p_nombre: nombre || null, p_tel: tel || null, p_marketing: marketing ?? null })); },
    async salirCliente() { await cliente().auth.signOut(); },
    // Pago online: la función del servidor crea el pago en Stripe y devuelve la página de pago.
    async iniciarPago(token, volver) {
      const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/stripe-checkout`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONFIG.supabaseKey },
        body: JSON.stringify({ token, volver }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) throw new Error('PAGO: ' + (d.error || 'no se ha podido iniciar el pago'));
      return d.url;
    },
    async localesConPedidos() { return ok(await cliente().from('locales').select('id,nombre,acepta_pedidos,pago_online,pago_local,acepta_reservas').order('nombre')); },
    // ── reservas (público) ──
    async crearReserva(r) {
      return ok(await cliente().rpc('crear_reserva', { p_local: r.local, p_fecha: new Date(r.fecha).toISOString(), p_personas: +r.personas,
        p_nombre: r.nombre, p_tel: r.tel, p_email: r.email || null, p_notas: r.notas || '', p_origen: r.origen || 'web' }));
    },
    async verReserva(token) { return ok(await cliente().rpc('ver_reserva', { p_token: token })); },
    async horasReserva(local, dia, personas) { return ok(await cliente().rpc('horas_reserva', { p_local: local, p_dia: dia, p_personas: +personas || 2 })); },
    async guardarConfigReservas(local, config, aforo, maxPersonas) { ok(await cliente().rpc('guardar_config_reservas', { p_local: local, p_config: config, p_aforo: aforo, p_max_personas: maxPersonas })); },
    async diasEspeciales(local) { return ok(await cliente().from('reservas_especiales').select('*').eq('local', local).gte('fecha', new Date().toISOString().slice(0, 10)).order('fecha')); },
    async guardarDiaEspecial(local, d) { ok(await cliente().rpc('guardar_dia_especial', { p_local: local, p_fecha: d.fecha, p_cerrado: !!d.cerrado, p_turnos: d.turnos || null, p_aforo: d.aforo || null, p_nota: d.nota || null, p_borrar: !!d.borrar })); },
    async cancelarReserva(token) { ok(await cliente().rpc('cancelar_reserva', { p_token: token })); },
    // ── reservas y clientes (personal) ──
    async reservasEntre(local, desde, hasta) { return ok(await cliente().from('reservas').select('*').eq('local', local).gte('fecha', desde).lt('fecha', hasta).order('fecha')); },
    async actualizarReserva(id, cambios) { ok(await cliente().from('reservas').update(cambios).eq('id', id)); },
    async listarClientes(buscar) { return ok(await cliente().rpc('listar_clientes', { p_buscar: buscar || null })); },
    async historialCliente(tel) { return ok(await cliente().rpc('historial_cliente', { p_tel: tel })); },
    async actualizarCliente(tel, cambios) { ok(await cliente().from('clientes').update({ ...cambios, actualizado: new Date().toISOString() }).eq('telefono', tel)); },
    async estadoPedido(token) { return ok(await cliente().rpc('estado_pedido', { p_token: token })); },
    seguirPedido(token, cb) {
      // El cliente no puede leer la tabla (RLS), así que pregunta cada 15 s.
      const t = setInterval(async () => { try { cb(await this.estadoPedido(token)); } catch (e) { /* sin red */ } }, 15000);
      return () => clearInterval(t);
    },
    async sesion() {
      const { data } = await cliente().auth.getSession(); if (!data.session) return null;
      const filas = ok(await cliente().from('staff').select('local, rol'));
      return { email: data.session.user.email, locales: filas.map(r => r.local), roles: Object.fromEntries(filas.map(r => [r.local, r.rol])) };
    },
    async entrar(email, pass) { ok(await cliente().auth.signInWithPassword({ email, password: pass })); return this.sesion(); },
    // TPV camarero: sólo usuario + PIN. La función del servidor comprueba (con bloqueo) y devuelve la sesión de esa persona.
    async entrarCamarero(usuario, pin) {
      const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/tpv-camarero`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CONFIG.supabaseKey }, body: JSON.stringify({ usuario, pin }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) throw new Error('PIN: ' + (j.error || 'no se ha podido entrar'));
      ok(await cliente().auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token }));
      return { ...(await this.sesion()), persona: j.persona };
    },
    async salir() { await cliente().auth.signOut(); },
    // Entrar sin contraseña: Supabase manda un enlace al email (sólo a usuarios que ya existen).
    async enlaceEmail(email) {
      ok(await cliente().auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } }));
    },
    async cambiarPassword(nueva) { ok(await cliente().auth.updateUser({ password: nueva })); },
    async pedidosDelDia(local) {
      // Los de hoy + los pedidos web/teléfono de los 2 días anteriores que siguen sin terminar (sin cobrar o sin
      // entregar): antes desaparecían a medianoche y no había forma de cobrarlos en el TPV ni de verlos en cocina.
      const dia = partesMadrid(new Date()).fecha, desde = partesMadrid(new Date(Date.now() - 2 * 864e5)).fecha;
      return ok(await cliente().from('pedidos').select('*').eq('local', local)
        .or(`dia.eq.${dia},and(dia.gte.${desde},canal.neq.sala,estado.in.(${PENDIENTES.join(',')}))`)
        .order('dia').order('numero'));
    },
    async actualizarPedido(id, cambios) { ok(await cliente().from('pedidos').update(cambios).eq('id', id)); },
    async actualizarLocal(id, cambios) { ok(await cliente().from('locales').update(cambios).eq('id', id)); },
    async marcarAgotado(local, productoId, agotado) {
      if (agotado) ok(await cliente().from('agotados').upsert({ local, producto_id: productoId }));
      else ok(await cliente().from('agotados').delete().eq('local', local).eq('producto_id', productoId));
    },
    escuchar(local, cb) {
      const ch = cliente().channel('cocina-' + local)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos', filter: `local=eq.${local}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'locales', filter: `id=eq.${local}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'agotados', filter: `local=eq.${local}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'cuentas', filter: `local=eq.${local}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas', filter: `local=eq.${local}` }, cb)
        .subscribe();
      return () => cliente().removeChannel(ch);
    },
    // ── sala ──
    async mesas(local) { return ok(await cliente().from('mesas').select('*').eq('local', local).eq('activa', true).order('orden')); },
    async guardarPlano(local, elementos) { return ok(await cliente().rpc('guardar_plano', { p_local: local, p_elementos: elementos })); },
    // ── admin ──
    async guardarCarta(local, datos) { return ok(await cliente().rpc('guardar_carta', { p_local: local, p_datos: datos })); },
    async subirFoto(local, archivo) {
      const ext = (archivo.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
      const ruta = `${local}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      ok(await cliente().storage.from('carta').upload(ruta, archivo, { cacheControl: '31536000', contentType: archivo.type }));
      return cliente().storage.from('carta').getPublicUrl(ruta).data.publicUrl;
    },
    async guardarLocal(id, datos) { ok(await cliente().rpc('guardar_local', { p_local: id, p_datos: datos })); },
    async staffDelLocal(local) { return ok(await cliente().rpc('listar_staff', { p_local: local })); },
    // Todo el equipo (también quien aún no tiene acceso a ningún local), con sus accesos {local: rol}.
    async usuariosEquipo() { return ok(await cliente().rpc('listar_usuarios_equipo')); },
    // Alta completa: crea el usuario de acceso (si no existe) y le da el rol en el local.
    async anadirStaff(local, email, rol, password) {
      const { data } = await cliente().auth.getSession(); if (!data.session) throw new Error('PERMISO: entra de nuevo en el admin');
      const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/alta-usuario`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + data.session.access_token },
        body: JSON.stringify({ local, email, rol, password: password || '' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('USUARIO: ' + (j.error || 'no se ha podido dar de alta'));
      return j;
    },
    async cambiarRol(local, email, rol) { ok(await cliente().rpc('cambiar_rol', { p_local: local, p_email: email, p_rol: rol })); },
    async quitarStaff(local, email) { ok(await cliente().rpc('quitar_staff', { p_local: local, p_email: email })); },
    async ticketsEntre(local, desde, hasta) { return todas(() => deLocal(cliente().from('tickets').select('*'), local).gte('fecha', desde).lt('fecha', hasta).order('numero').order('id')); },
    async facturasEntre(local, desde, hasta) {
      return ok(await cliente().from('facturas').select('*').eq('local', local).gte('fecha', desde).lt('fecha', hasta).order('fecha', { ascending: false }))
        .map(f => ({ ...f, numero: f.serie + '-' + String(f.numero).padStart(6, '0'), ticket: f.ticket_ref })); },
    async ticketPorRef(local, serie, numero) { return ok(await cliente().from('tickets').select('id,serie,numero,fecha,total').eq('local', local).eq('serie', serie).eq('numero', numero).maybeSingle()); },
    async solicitarFactura(ticket, datos) { return ok(await cliente().rpc('solicitar_factura', { p_ticket: ticket, p_datos: datos })); },
    // ── Delivery (Uber/Glovo) y costes de escandallo (sólo encargados) ──
    async deliveryEntre(desde, hasta) { return todas(() => cliente().from('delivery_diario').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha').order('local').order('plataforma')); },
    async deliveryMensual(desde, hasta) { return ok(await cliente().from('delivery_mensual').select('*').gte('mes', desde).lte('mes', hasta).order('mes')); },
    async informesDiarios(desde, hasta) { return ok(await cliente().from('informe_diario').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false })); },
    async guardarDeliveryMensual(filas, fuente) { return ok(await cliente().rpc('guardar_delivery_mensual', { p_filas: filas || [], p_fuente: fuente || 'agente' })); },
    async guardarInforme(fecha, datos, fuente) { ok(await cliente().rpc('guardar_informe_diario', { p_fecha: fecha, p_datos: datos, p_fuente: fuente || 'agente' })); },
    async resumenesDelivery(desde, hasta) { return ok(await cliente().from('delivery_resumen').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false })); },
    async guardarDelivery(filas, resumenes, fuente) { return ok(await cliente().rpc('guardar_delivery', { p_filas: filas || [], p_resumenes: resumenes || [], p_fuente: fuente || 'manual' })); },
    // Documentos del admin (costes fijos por local, menús de marketing, presupuestos de catering): tabla admin_docs, sólo encargados.
    async docs(local, tipo) { let q = cliente().from('admin_docs').select('*').eq('local', local); if (tipo) q = q.eq('tipo', tipo); return ok(await q.order('actualizado', { ascending: false })); },
    async guardarDoc(d) { const fila = { local: d.local, tipo: d.tipo, titulo: d.titulo || null, datos: d.datos || {}, actualizado: new Date().toISOString() };
      if (d.id) return ok(await cliente().from('admin_docs').update(fila).eq('id', d.id).select().single());
      return ok(await cliente().from('admin_docs').insert(fila).select().single()); },
    async borrarDoc(id) { ok(await cliente().from('admin_docs').delete().eq('id', id)); },
    // Peticiones de catering de la web (necesita 73-catering-admin; si no está, devuelve null)
    async cateringPeticiones() { const { data, error } = await cliente().rpc('catering_peticiones'); if (error) { if (/function|not find|does not exist|PGRST202/i.test(error.message + error.code)) return null; throw error; } return data || []; },
    async cateringEstado(id, estado) { ok(await cliente().rpc('catering_estado', { p_id: id, p_estado: estado })); },
    async enCasaPedidos(desde) { const { data, error } = await cliente().rpc('en_casa_pedidos', desde ? { p_desde: desde } : {}); if (error) { if (/function|not find|does not exist|PGRST202/i.test(error.message + error.code)) return null; throw error; } return data || []; },
    async enCasaEstado(id, estado) { ok(await cliente().rpc('en_casa_estado', { p_id: id, p_estado: estado })); },
    // Rasca de Navidad (SQL 106; si no está, el panel devuelve null)
    async rascaPanel() { const { data, error } = await cliente().rpc('rasca_panel'); if (error) { if (/function|not find|does not exist|PGRST202/i.test(error.message + error.code)) return null; throw error; } return data; },
    async rascaGuardar(a, ps) { ok(await cliente().rpc('rasca_guardar', { p_ajustes: a, p_premios: ps })); },
    async rascaReenviar(id) { ok(await cliente().rpc('rasca_reenviar', { p_id: id })); },
    async rascaPases(local, n) { return ok(await cliente().rpc('rasca_pases_nuevos', { p_local: local, p_n: n })); },
    async rascaCanjear(codigo, local) { return ok(await cliente().rpc('rasca_canjear', { p_codigo: codigo, p_local: local })); },
    async costes(local) { return Object.fromEntries(ok(await cliente().from('costes_producto').select('producto,coste,fuente').eq('local', local)).map(r => [r.producto, r])); },
    async ajustesDelivery() { const r = ok(await cliente().from('delivery_ajustes').select('datos').maybeSingle()); return (r && r.datos) || {}; },
    async guardarAjustesDelivery(d) { ok(await cliente().rpc('guardar_ajustes_delivery', { p_datos: d })); },
    async guardarCostes(local, costes) { return ok(await cliente().rpc('guardar_costes', { p_local: local, p_costes: costes })); },
    async costesEscandallo() { return ok(await cliente().rpc('costes_escandallo')); },
    async escandallosDetalle() { return ok(await cliente().rpc('escandallos_detalle')); },
    async analisisDiario(local, desde, hasta) { return ok(await cliente().rpc('analisis_diario', { p_local: local, p_desde: desde, p_hasta: hasta })) || []; },
    async guardarLastappDia(local, fecha, ventas, productos) { return ok(await cliente().rpc('guardar_lastapp_dia', { p_local: local, p_fecha: fecha, p_ventas: ventas, p_productos: productos })); },
    async pedidosEntre(local, desde, hasta) { return ok(await cliente().from('pedidos').select('*').eq('local', local).gte('creado', desde).lt('creado', hasta).order('creado')); },
    async cuentasEntre(local, desde, hasta) { return ok(await cliente().from('cuentas').select('*').eq('local', local).gte('abierta', desde).lt('abierta', hasta).order('abierta')); },
    async ventasImportadasEntre(local, desde, hasta) { return todas(() => deLocal(cliente().from('ventas_importadas').select('*'), local).gte('fecha', desde).lt('fecha', hasta).order('fecha').order('id')); },
    // Productos de periodos importados que se solapan con [desde, hasta).
    async productosImportados(local, desde, hasta) {
      return todas(() => deLocal(cliente().from('productos_importados').select('*'), local).lt('desde', diaMadrid(hasta)).gt('hasta', diaMadrid(desde)).order('id'));
    },
    async cuentasAbiertas(local) { return ok(await cliente().from('cuentas').select('*').eq('local', local).eq('estado', 'abierta')); },
    async abrirCuenta({ local, mesa_id, nombre, para_llevar, comensales }) {
      return ok(await cliente().rpc('abrir_cuenta', { p_local: local, p_mesa_id: mesa_id || null, p_nombre: nombre || null,
        p_para_llevar: !!para_llevar, p_comensales: comensales || null }));
    },
    async enviarComanda(cuenta, lineas, notas) { return ok(await cliente().rpc('enviar_comanda', { p_cuenta: cuenta, p_lineas: lineas, p_notas: notas || '' })); },
    async enviarComandaEspera(cuenta, lineas, notas) { return ok(await cliente().rpc('enviar_comanda_espera', { p_cuenta: cuenta, p_lineas: lineas, p_notas: notas || '' })); },
    async marcharPedido(id) { ok(await cliente().from('pedidos').update({ en_espera: false, marchado: new Date().toISOString() }).eq('id', id)); },
    async pedidosDeCuenta(cuenta) { return ok(await cliente().from('pedidos').select('*').eq('cuenta_id', cuenta).order('numero')); },
    async moverCuenta(cuenta, mesa) { ok(await cliente().rpc('mover_cuenta', { p_cuenta: cuenta, p_mesa_id: mesa })); },
    async pasarLineas(origen, destino, items) { return ok(await cliente().rpc('pasar_lineas', { p_origen: origen, p_destino: destino, p_items: items })); },
    async juntarCuentas(origen, destino) { return ok(await cliente().rpc('juntar_cuentas', { p_origen: origen, p_destino: destino })); },
    async unirMesas(cuenta, ids) { return ok(await cliente().rpc('unir_mesas', { p_cuenta: cuenta, p_mesas: ids })); },
    async cerrarPlataforma(cuenta, plataforma) { ok(await cliente().rpc('cerrar_plataforma', { p_cuenta: cuenta, p_plataforma: plataforma })); },
    async anularCuenta(cuenta, motivo, pin) { ok(await cliente().rpc('anular_cuenta', { p_cuenta: cuenta, p_motivo: motivo, p_pin: pin || null })); },
    // ── Control: productos quitados, clave de encargado, pre-cuentas, cierre de caja ──
    async anularLinea(pedido, indice, cantidad, motivo, pin) {
      return ok(await cliente().rpc('anular_linea', { p_pedido: pedido, p_indice: indice, p_cantidad: cantidad, p_motivo: motivo, p_pin: pin || null }));
    },
    async apuntarPinFallido(local, accion) { try { await cliente().rpc('apuntar_pin_fallido', { p_local: local, p_accion: accion }); } catch (e) {} },
    async fijarPin(pin) { ok(await cliente().rpc('fijar_mi_pin', { p_pin: pin })); },
    async registrarPrecuenta(cuenta, total) { try { await cliente().rpc('registrar_precuenta', { p_cuenta: cuenta, p_total: total }); } catch (e) {} },
    async resumenCaja(local) { return ok(await cliente().rpc('resumen_caja', { p_local: local })); },
    async cerrarCaja(local, contado, retirado, notas, pin) { return ok(await cliente().rpc('cerrar_caja', { p_local: local, p_contado: contado, p_retirado: retirado, p_notas: notas || '', p_pin: pin || null })); },
    async ultimoCierre(local) { return ok(await cliente().from('cierres_tpv').select('hasta,cierra_nombre,en_turno_nombre').eq('local', local).order('hasta', { ascending: false }).limit(1).maybeSingle()); },
    async movimientosCaja(local) { return ok(await cliente().rpc('movimientos_caja', { p_local: local })) || []; },
    async movimientoCaja(local, tipo, importe, motivo, pin) { return ok(await cliente().rpc('movimiento_caja', { p_local: local, p_tipo: tipo, p_importe: importe, p_motivo: motivo, p_pin: pin || null })); },
    async auditoria(local, desde, hasta) { return ok(await cliente().rpc('listar_auditoria', { p_local: local, p_desde: desde, p_hasta: hasta })); },
    async cierres(local, desde, hasta) { return ok(await cliente().rpc('listar_cierres', { p_local: local, p_desde: desde, p_hasta: hasta })).map(r => r.c); },
    async dejarResena({ local, nota, comentario, nombre, contacto, pedido, ticket, origen }) {
      return ok(await cliente().rpc('dejar_resena', { p_local: local || null, p_nota: nota, p_comentario: comentario || null, p_nombre: nombre || null,
        p_contacto: contacto || null, p_pedido: pedido || null, p_origen: origen || 'web', p_ticket: ticket || null }));
    },
    async ticketParaValorar(id) { return ok(await cliente().rpc('ticket_para_valorar', { p_ticket: id })); },
    // Equipo con PIN
    async turnoActual(local) { return ok(await cliente().rpc('turno_actual', { p_local: local })); },
    async entrarPin(local, pin) { return ok(await cliente().rpc('entrar_pin', { p_local: local, p_pin: pin })); },
    async salirTurno(local) { ok(await cliente().rpc('salir_turno', { p_local: local })); },
    async equipo() { return ok(await cliente().rpc('listar_equipo')); },
    async guardarEquipo(filas) { return ok(await cliente().rpc('guardar_equipo', { p_filas: filas })); },
    async googleFichas() { return Object.fromEntries(ok(await cliente().from('google_fichas').select('*')).map(r => [r.local, r])); },
    async googleResenas(local) { let q = cliente().from('google_resenas').select('*').order('fecha', { ascending: false, nullsFirst: false }).limit(500); if (local) q = q.eq('local', local); return ok(await q); },
    async guardarGoogle(fichas, resenas) { return ok(await cliente().rpc('guardar_google', { p_fichas: fichas || [], p_resenas: resenas || [] })); },
    async resenas(local, desde, hasta) { return ok(await cliente().rpc('listar_resenas', { p_local: local, p_desde: desde, p_hasta: hasta })).map(r => r.r); },
    async gestionarResena(id, estado, nota) { ok(await cliente().rpc('gestionar_resena', { p_id: id, p_estado: estado, p_nota_interna: nota || null })); },
    async enlacesResenas() { return Object.fromEntries(ok(await cliente().from('resenas_enlaces').select('local,url')).map(r => [r.local, r.url])); },
    async guardarEnlaceResenas(local, url) { ok(await cliente().rpc('guardar_enlace_resenas', { p_local: local, p_url: url || '' })); },
    async informeEmpleados(local, desde, hasta) { return ok(await cliente().rpc('informe_empleados', { p_local: local, p_desde: desde, p_hasta: hasta })); },
    // items = [{pedido, indice, cantidad}] → cobra sólo esos productos (dividir la cuenta).
    async cobrar({ cuenta, pedido, metodo, entregado, promocion, nota, items, propina }) {
      if (items) return ok(await cliente().rpc('cobrar_parte', { p_cuenta: cuenta, p_items: items, p_metodo: metodo,
        p_entregado: entregado ?? null, p_promocion: promocion || null, p_nota: nota || null, p_propina: propina || 0 }));
      return ok(await cliente().rpc('cobrar', { p_cuenta: cuenta || null, p_pedido: pedido || null, p_metodo: metodo,
        p_entregado: entregado ?? null, p_promocion: promocion || null, p_nota: nota || null, p_propina: propina || 0 }));
    },
    async cobrarParteIgual({ cuenta, partes, metodo, entregado, propina }) {
      return ok(await cliente().rpc('cobrar_parte_igual', { p_cuenta: cuenta, p_partes: partes, p_metodo: metodo, p_entregado: entregado ?? null, p_propina: propina || 0 }));
    },
    async ponerComensales(cuenta, n) { ok(await cliente().rpc('poner_comensales', { p_cuenta: cuenta, p_n: n || null })); },
    async descontarLinea(pedido, indice, cantidad, pct, motivo, pin) {
      return ok(await cliente().rpc('descontar_linea', { p_pedido: pedido, p_indice: indice, p_cantidad: cantidad, p_pct: pct, p_motivo: motivo, p_pin: pin || null }));
    },
    async atenderMesa(local, mesa) { ok(await cliente().rpc('atender_mesa', { p_local: local, p_mesa: mesa })); },
    async guardarQrLocal(local, activo) { ok(await cliente().rpc('guardar_qr_local', { p_local: local, p_activo: !!activo })); },
    async nuevoQrMesa(local, mesa) { return ok(await cliente().rpc('nuevo_qr_mesa', { p_local: local, p_mesa: mesa })); },
    // ── QR de mesa (público: el código de la mesa se comprueba en el servidor) ──
    async mesaQR(local, mesa, token) { return ok(await cliente().rpc('mesa_qr', { p_local: local, p_mesa: mesa, p_token: token })); },
    async pedirEnMesa(local, mesa, token, lineas, notas, nombre) {
      return ok(await cliente().rpc('pedir_en_mesa', { p_local: local, p_mesa: mesa, p_token: token, p_lineas: lineas, p_notas: notas || '', p_nombre: nombre || '' }));
    },
    async avisarMesa(local, mesa, token, tipo) { ok(await cliente().rpc('avisar_mesa', { p_local: local, p_mesa: mesa, p_token: token, p_tipo: tipo })); },
    async prepararPagoMesa(local, mesa, token, propina, email) {
      return ok(await cliente().rpc('preparar_pago_mesa', { p_local: local, p_mesa: mesa, p_token: token, p_propina: propina || 0, p_email: email || null }));
    },
    async estadoPagoMesa(token) { return ok(await cliente().rpc('estado_pago_mesa', { p_token: token })); },
    // Contraseña olvidada: Supabase manda un enlace al email; al volver se pide la nueva.
    async recuperarPassword(email) { ok(await cliente().auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    // Un encargado pone contraseña nueva a alguien de su equipo (función alta-usuario).
    async cambiarClaveDe(local, email, password) {
      const { data } = await cliente().auth.getSession();
      const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/alta-usuario`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + (data.session ? data.session.access_token : '') },
        body: JSON.stringify({ accion: 'password', local, email, password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('USUARIO: ' + (d.error || 'no se ha podido cambiar la contraseña'));
    },
    async promociones(local) { return ok(await cliente().from('promociones').select('*').eq('local', local).order('codigo')); },
    async guardarPromocion(local, promo) { return ok(await cliente().rpc('guardar_promocion', { p_local: local, p_promo: promo })); },
    async borrarPromocion(local, id) { ok(await cliente().rpc('borrar_promocion', { p_local: local, p_id: id })); },
    async ticketsDelDia(local) {
      const d = new Date(); d.setHours(0, 0, 0, 0);
      return ok(await cliente().from('tickets').select('*').eq('local', local).gte('fecha', d.toISOString()).order('numero'));
    },
  };

  const euros = c => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });

  /* ── Pantallas de entrada: añadir "recibir enlace por email" ── */
  document.addEventListener('DOMContentLoaded', () => {
    const f = document.getElementById('form-entrar'); if (!f || DEMO) return;
    const err = document.getElementById('e-error'), em = document.getElementById('e-email');
    const sep = document.createElement('p'); sep.className = 'e-o'; sep.textContent = 'o, sin contraseña';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'b'; b.textContent = 'Enviarme un enlace para entrar';
    const ayuda = document.createElement('p'); ayuda.className = 'e-ayuda';
    ayuda.textContent = 'Escribe tu email arriba y pulsa el botón: te llega un correo con un enlace que te deja dentro.';
    f.append(sep, b, ayuda);
    b.onclick = async () => {
      err.hidden = true; const email = em.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Escribe primero tu email.'; err.hidden = false; em.focus(); return; }
      b.disabled = true; b.textContent = 'Enviando…';
      try {
        await (DEMO ? demo : real).enlaceEmail(email);
        ayuda.innerHTML = '<b>Correo enviado.</b> Abre el email de “Supabase Auth” en el Gmail del negocio y pulsa el enlace desde este mismo dispositivo. Si no llega en 2 minutos, mira en Spam.';
        b.textContent = 'Reenviar enlace';
      } catch (ex) {
        const t = String(ex.message || ex);
        err.textContent = /rate|seconds|limit/i.test(t) ? 'Has pedido demasiados enlaces seguidos. Espera un minuto y vuelve a probar.'
          : /signups not allowed|not found|Invalid/i.test(t) ? 'Ese email no tiene usuario en el sistema.' : 'No se ha podido enviar el enlace: ' + t;
        err.hidden = false; b.textContent = 'Enviarme un enlace para entrar';
      } finally { b.disabled = false; }
    };
  });

  /** Si el usuario trabaja en varios locales, cambia el nombre del local de la barra por un selector. */
  async function selectorLocal(contenedor, locales, actual, alCambiar) {
    if (!contenedor || !locales || locales.length < 2) return;
    const api = DEMO ? demo : real;
    const nombres = await Promise.all(locales.map(async id => { try { return [id, (await api.local(id)).nombre.replace(/^Órale Padre\s*/, '')]; } catch (e) { return [id, id]; } }));
    const sel = document.createElement('select'); sel.className = 'sel-local'; sel.setAttribute('aria-label', 'Local');
    sel.innerHTML = nombres.map(([id, n]) => `<option value="${id}">${n}</option>`).join(''); sel.value = actual;
    sel.onchange = () => alCambiar(sel.value);
    contenedor.replaceWith(sel);
  }

  /* Puesto que prepara cada producto: 'cocina' o 'barra'. Manda el del producto; si no tiene,
     el de su categoría; si tampoco, las categorías "Bebidas" y "Burritos" van a barra y el resto a cocina. */
  const cachePuestos = new WeakMap();
  /** Campana de aviso (pedido nuevo): tono «ding-dong» fuerte, con compresor para que se oiga en una cocina con ruido.
      rondas = cuántas veces se repite (cada ronda ~0,8 s). Devuelve false si el navegador aún no deja sonar. */
  function campana(audio, rondas = 3) {
    if (!audio) return false;
    try {
      if (audio.state === 'suspended') audio.resume();
      const comp = audio.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
      const master = audio.createGain(); master.gain.value = 1; comp.connect(master).connect(audio.destination);
      const t0 = audio.currentTime + 0.02;
      for (let r = 0; r < rondas; r++) {
        [[1568, 0], [1175, 0.26], [1568, 0.52]].forEach(([f, d]) => {
          const t = t0 + r * 0.85 + d;
          [['square', 1, 0.55], ['triangle', 2, 0.35]].forEach(([tipo, mult, vol]) => {
            const o = audio.createOscillator(), g = audio.createGain();
            o.type = tipo; o.frequency.value = f * mult;
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
            o.connect(g).connect(comp); o.start(t); o.stop(t + 0.25);
          });
        });
      }
      return audio.state !== 'suspended';
    } catch (e) { return false; }
  }

  function puestoDe(carta, productoId) {
    if (!carta) return 'cocina';
    let m = cachePuestos.get(carta);
    if (!m) {
      m = new Map();
      (carta.categorias || []).forEach(c => { const pc = c.puesto || (/bebida|burrito/i.test((c.nombre || '') + ' ' + (c.clave || '')) ? 'barra' : 'cocina');
        (c.productos || []).forEach(id => { if (!m.has(id)) m.set(id, pc); }); });
      (carta.productos || []).forEach(p => { if (p.puesto) m.set(p.id, p.puesto); });
      cachePuestos.set(carta, m);
    }
    return m.get(productoId) || 'cocina';
  }

  /* Tipo de producto por su categoría: icono en pantalla y bloque en el ticket de cocina.
     El orden es el de salida en cocina: entrantes primero, bebidas al final. */
  const TIPOS = [
    { k: 'entrantes', re: /botana|entrante|nacho|alita|apachurr/i, ico: '🧀', nom: 'ENTRANTES' },
    { k: 'tacos', re: /taco/i, ico: '🌮', nom: 'TACOS' },
    { k: 'quesadillas', re: /quesadilla/i, ico: '🫓', nom: 'QUESADILLAS' },
    { k: 'burritos', re: /burrito|burro/i, ico: '🌯', nom: 'BURRITOS' },
    { k: 'bowls', re: /bowl|nude/i, ico: '🥗', nom: 'BOWLS' },
    { k: 'combos', re: /combo|men[uú]/i, ico: '🍱', nom: 'COMBOS Y MENÚS' },
    { k: 'postres', re: /postre/i, ico: '🍰', nom: 'POSTRES' },
    { k: 'bebidas', re: /bebida/i, ico: '🥤', nom: 'BEBIDAS' },
  ];
  // Uber Eats / Glovo: se reconocen por el nombre de la cuenta o del pedido ("Uber · 1234").
  const plataformaDe = t => /^uber\b/i.test(String(t || '').trim()) ? 'uber' : /^glovo\b/i.test(String(t || '').trim()) ? 'glovo' : '';
  const OTRO = { k: 'otros', ico: '🍽️', nom: 'OTROS' };
  const cacheTipos = new WeakMap();
  function tipoDe(carta, productoId, nombre) {
    let m = carta && cacheTipos.get(carta);
    if (carta && !m) {
      m = new Map();
      (carta.categorias || []).forEach(c => { const t = TIPOS.find(x => x.re.test((c.nombre || '') + ' ' + (c.clave || '')));
        if (t) (c.productos || []).forEach(id => { if (!m.has(id)) m.set(id, t); }); });
      cacheTipos.set(carta, m);
    }
    return (m && m.get(productoId)) || TIPOS.find(x => x.re.test(nombre || '')) || OTRO;
  }
  const ordenTipo = t => { const i = TIPOS.indexOf(t); return i < 0 ? 98 : i; };
  // "Sin cebolla" = quitar · "Extra: …" = añadir · "Sin extras" no dice nada (no se muestra).
  const claseOpcion = n => /^sin extras?$/i.test(String(n || '').trim()) ? 'nada' : /^sin\b|^no\b|^quitar\b/i.test(String(n || '').trim()) ? 'sin' : /^extra|^con extra|^doble|^\+/i.test(String(n || '').trim()) ? 'extra' : 'op';

  window.OP = { api: DEMO ? demo : real, selectorLocal, DEMO, CONFIG, franjas, enHorario, hhmm, partesMadrid, delDia,
                indexar, precioLinea, fotoLineas, calculaTicket, descuentoPromo, lineasParteIgual, mensajeError, euros, puestoDe, campana, tipoDe, ordenTipo, claseOpcion, plataformaDe };
})();
