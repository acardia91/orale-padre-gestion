/* ÓRALE PADRE · admin · Paquete mensual para la gestoría (Excel)
   Un .xlsx por mes con todo lo que la gestoría necesita para contabilizar:
     Resumen · Facturas emitidas (tickets) · Facturas con NIF · Por día ·
     Cierres de caja · Uber y Glovo · Last App.
   Los importes van como números (euros con 2 decimales), listos para sumar.
   La librería de Excel (SheetJS) se carga sólo al pulsar el botón. */
(function () {
  'use strict';
  const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  const TZ = 'Europe/Madrid';
  const eur = c => Math.round(c || 0) / 100;
  const dia = d => new Date(d).toLocaleDateString('es-ES', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
  const hora = d => new Date(d).toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const diaISO = d => new Date(d).toLocaleDateString('sv-SE', { timeZone: TZ });
  const PAGO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', stripe: 'Online (web)', mixto: 'Mixto' };
  const PLAT = { uber: 'Uber Eats', glovo: 'Glovo' };
  const ivaDe = (desglose, tipo) => (desglose || []).filter(d => Number(d.tipo) === tipo).reduce((s, d) => ({ base: s.base + (d.base || 0), cuota: s.cuota + (d.cuota || 0) }), { base: 0, cuota: 0 });

  function cargarLib() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((ok, mal) => {
      const s = document.createElement('script'); s.src = XLSX_URL; s.async = true;
      s.onload = () => window.XLSX ? ok(window.XLSX) : mal(new Error('No se pudo cargar la librería de Excel'));
      s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel (¿sin conexión?)'));
      document.head.appendChild(s);
    });
  }

  // Hoja a partir de filas de objetos; columnas de euros con formato 0,00.
  function hoja(XLSX, filas, cabeceras, euros, titulo) {
    const aoa = [];
    if (titulo) aoa.push([titulo], []);
    aoa.push(cabeceras);
    filas.forEach(f => aoa.push(cabeceras.map(c => f[c] ?? '')));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const r0 = titulo ? 3 : 1;   // primera fila de datos (0-based)
    cabeceras.forEach((c, j) => {
      if (!euros.includes(c)) return;
      for (let i = r0; i < aoa.length; i++) {
        const ref = XLSX.utils.encode_cell({ r: i, c: j });
        if (ws[ref] && typeof ws[ref].v === 'number') ws[ref].z = '#,##0.00';
      }
    });
    ws['!cols'] = cabeceras.map(c => ({ wch: Math.max(10, Math.min(40, String(c).length + 2,
      ...filas.slice(0, 200).map(f => String(f[c] ?? '').length + 2))) }));
    return ws;
  }

  /* locales: [{id, nombre}] a incluir · desde/hasta: Date (hasta exclusivo) */
  async function paquete({ locales, desde, hasta, etiqueta }) {
    const { api } = window.OP;
    const XLSX = await cargarLib();
    const d = desde.toISOString(), h = hasta.toISOString();
    const ultimo = new Date(hasta.getTime() - 86400000);
    const nom = id => ((locales.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');

    const datos = await Promise.all(locales.map(async l => {
      const [ts, fs, cz, imp] = await Promise.all([
        api.ticketsEntre(l.id, d, h),
        api.facturasEntre ? api.facturasEntre(l.id, d, h).catch(() => []) : [],
        api.cierres ? api.cierres(l.id, d, h).catch(() => []) : [],
        api.ventasImportadasEntre ? api.ventasImportadasEntre(l.id, d, h).catch(() => []) : [],
      ]);
      return { l, ts, fs, cz, imp };
    }));
    const delivery = (api.deliveryEntre ? await api.deliveryEntre(diaISO(desde), diaISO(ultimo)).catch(() => []) : [])
      .filter(r => locales.some(l => l.id === r.local));

    // ── Facturas emitidas (tickets propios) ──
    const sustituida = new Map(datos.flatMap(x => x.fs.map(f => [f.ticket_id, f.numero])));
    const emitidas = datos.flatMap(({ l, ts }) => ts.map(t => {
      const i10 = ivaDe(t.desglose_iva, 10), i21 = ivaDe(t.desglose_iva, 21), i4 = ivaDe(t.desglose_iva, 4);
      return { 'Local': nom(l.id), 'Serie': t.serie, 'Número': t.numero, 'Fecha': dia(t.fecha), 'Hora': hora(t.fecha),
        'Tipo': sustituida.has(t.id) ? 'Simplificada sustituida por ' + sustituida.get(t.id) : 'Simplificada',
        'Base 10%': eur(i10.base), 'IVA 10%': eur(i10.cuota), 'Base 21%': eur(i21.base), 'IVA 21%': eur(i21.cuota),
        'Base 4%': eur(i4.base), 'IVA 4%': eur(i4.cuota), 'Total': eur(t.total), 'Propina (sin IVA)': eur(t.propina),
        'Descuento': eur(t.descuento), 'Forma de pago': PAGO[t.metodo] || t.metodo, 'Canal': t.cuenta_id ? 'Sala / barra / llevar' : 'Web',
        'Razón social': (t.emisor || {}).razon_social || '', 'CIF emisor': (t.emisor || {}).cif || '', 'Huella (Verifactu)': t.hash, '_fecha': t.fecha, '_local': l.id, '_t': t };
    })).sort((a, b) => a['Local'].localeCompare(b['Local']) || new Date(a._fecha) - new Date(b._fecha));

    // ── Facturas con NIF ──
    const conNif = datos.flatMap(({ l, fs }) => fs.map(f => {
      const i10 = ivaDe(f.desglose_iva, 10), i21 = ivaDe(f.desglose_iva, 21), c = f.cliente || {};
      return { 'Local': nom(l.id), 'Factura': f.numero, 'Fecha': dia(f.fecha), 'Sustituye al ticket': f.ticket, 'Fecha del ticket': dia(f.ticket_fecha),
        'NIF cliente': c.nif || '', 'Cliente': c.nombre || '', 'Dirección': [c.direccion, c.cp, c.poblacion].filter(Boolean).join(', '),
        'Base 10%': eur(i10.base), 'IVA 10%': eur(i10.cuota), 'Base 21%': eur(i21.base), 'IVA 21%': eur(i21.cuota), 'Total': eur(f.total),
        'CIF emisor': (f.emisor || {}).cif || '', 'Huella (Verifactu)': f.hash, '_fecha': f.fecha };
    })).sort((a, b) => new Date(a._fecha) - new Date(b._fecha));

    // ── Por día y local ──
    const porDia = new Map();
    emitidas.forEach(e => {
      const k = e._local + '|' + diaISO(e._fecha), t = e._t;
      const r = porDia.get(k) || { 'Local': e['Local'], 'Fecha': dia(e._fecha), _k: k, 'Tickets': 0, 'Base 10%': 0, 'IVA 10%': 0, 'Base 21%': 0, 'IVA 21%': 0, 'Total': 0, 'Efectivo': 0, 'Tarjeta': 0, 'Online (web)': 0, 'Propinas': 0 };
      r['Tickets']++; ['Base 10%', 'IVA 10%', 'Base 21%', 'IVA 21%', 'Total'].forEach(c => r[c] = Math.round((r[c] + e[c]) * 100) / 100);
      const col = t.metodo === 'efectivo' ? 'Efectivo' : t.metodo === 'tarjeta' ? 'Tarjeta' : 'Online (web)';
      r[col] = Math.round((r[col] + eur(t.total)) * 100) / 100; r['Propinas'] = Math.round((r['Propinas'] + eur(t.propina)) * 100) / 100;
      porDia.set(k, r);
    });
    const dias = [...porDia.values()].sort((a, b) => a._k.localeCompare(b._k));

    // ── Cierres de caja (Z) ──
    const cierres = datos.flatMap(({ l, cz }) => cz.map(c => ({ 'Local': nom(l.id), 'Desde': dia(c.desde) + ' ' + hora(c.desde), 'Cierre (Z)': dia(c.hasta) + ' ' + hora(c.hasta),
      'Tickets': c.tickets, 'Primer ticket': c.primer_ticket || '', 'Último ticket': c.ultimo_ticket || '', 'Efectivo': eur(c.efectivo), 'Tarjeta': eur(c.tarjeta), 'Online': eur(c.online),
      'Fondo inicial': eur(c.fondo_inicial), 'Contado': eur(c.efectivo_contado), 'Descuadre': eur(c.descuadre), 'Retirado': eur(c.retirado), 'Anulado': eur(c.importe_anulado), 'Notas': c.notas || '', '_f': c.hasta })))
      .sort((a, b) => new Date(a._f) - new Date(b._f));

    // ── Uber y Glovo ──
    const plataformas = delivery.map(r => ({ 'Local': nom(r.local), 'Fecha': dia(r.fecha + 'T12:00:00'), 'Plataforma': PLAT[r.plataforma] || r.plataforma, 'Pedidos': r.pedidos,
      'Ventas (IVA incl.)': eur(r.ventas), 'Comisión': r.comision != null ? eur(r.comision) : '', 'Promociones': r.promociones != null ? eur(r.promociones) : '',
      'Anuncios': r.anuncios != null ? eur(r.anuncios) : '', 'Neto a cobrar': r.neto != null ? eur(r.neto) : '', 'Cancelados': r.cancelados ?? '', '_k': r.local + r.fecha + r.plataforma }))
      .sort((a, b) => a._k.localeCompare(b._k));

    // ── Last App (ventas que factura Last App, sólo informativo) ──
    const lastapp = datos.flatMap(({ l, imp }) => imp.filter(v => v.estado === 'pagada').map(v => ({ 'Local': nom(l.id), 'Fecha': dia(v.fecha), 'Hora': hora(v.fecha), 'Cuenta en Last App': v.referencia,
      'Total': eur(v.total), 'Base estimada 10%': eur(v.base), 'IVA estimado 10%': eur(v.cuota), 'Forma de pago': PAGO[v.metodo] || v.metodo || '', '_f': v.fecha })))
      .sort((a, b) => a['Local'].localeCompare(b['Local']) || new Date(a._f) - new Date(b._f));

    // ── Resumen por local ──
    const suma = (arr, c) => Math.round(arr.reduce((s, x) => s + (Number(x[c]) || 0), 0) * 100) / 100;
    const resumen = locales.map(l => {
      const n = nom(l.id), em = emitidas.filter(e => e._local === l.id), dl = plataformas.filter(p => p['Local'] === n), la = lastapp.filter(v => v['Local'] === n);
      const uber = dl.filter(p => p['Plataforma'] === 'Uber Eats'), glovo = dl.filter(p => p['Plataforma'] === 'Glovo');
      const emisor = (em[0] && em[0]._t.emisor) || {};
      return { 'Local': n, 'Razón social': emisor.razon_social || '', 'CIF': emisor.cif || '', 'Tickets propios': em.length,
        'Base 10%': suma(em, 'Base 10%'), 'IVA 10%': suma(em, 'IVA 10%'), 'Base 21%': suma(em, 'Base 21%'), 'IVA 21%': suma(em, 'IVA 21%'),
        'Total TPV y web': suma(em, 'Total'), 'Efectivo': suma(em.filter(e => e._t.metodo === 'efectivo'), 'Total'), 'Tarjeta': suma(em.filter(e => e._t.metodo === 'tarjeta'), 'Total'),
        'Online (web)': suma(em.filter(e => e._t.metodo === 'stripe'), 'Total'), 'Propinas': suma(em, 'Propina (sin IVA)'),
        'Facturas con NIF': conNif.filter(f => f['Local'] === n).length,
        'Ventas Last App': suma(la, 'Total'), 'Uber ventas': suma(uber, 'Ventas (IVA incl.)'), 'Uber neto': suma(uber, 'Neto a cobrar'),
        'Glovo ventas': suma(glovo, 'Ventas (IVA incl.)'), 'Glovo neto': suma(glovo, 'Neto a cobrar'),
        'Total ventas (todas las vías)': Math.round((suma(em, 'Total') + suma(la, 'Total') + suma(uber, 'Ventas (IVA incl.)') + suma(glovo, 'Ventas (IVA incl.)')) * 100) / 100 };
    });
    if (resumen.length > 1) {
      const tot = { 'Local': 'TOTAL' };
      Object.keys(resumen[0]).forEach(c => { if (!['Local', 'Razón social', 'CIF'].includes(c)) tot[c] = suma(resumen, c); });
      resumen.push(tot);
    }

    // ── Libro ──
    const wb = XLSX.utils.book_new();
    const E = ['Base 10%', 'IVA 10%', 'Base 21%', 'IVA 21%', 'Base 4%', 'IVA 4%', 'Total', 'Propina (sin IVA)', 'Descuento', 'Efectivo', 'Tarjeta', 'Online (web)', 'Online', 'Propinas',
      'Total TPV y web', 'Ventas Last App', 'Uber ventas', 'Uber neto', 'Glovo ventas', 'Glovo neto', 'Total ventas (todas las vías)', 'Ventas (IVA incl.)', 'Comisión', 'Promociones',
      'Anuncios', 'Neto a cobrar', 'Base estimada 10%', 'IVA estimado 10%', 'Fondo inicial', 'Contado', 'Descuadre', 'Retirado', 'Anulado'];
    const cab = arr => arr.length ? Object.keys(arr[0]).filter(c => !c.startsWith('_')) : ['Sin datos en este mes'];
    const add = (nombre, arr, titulo) => XLSX.utils.book_append_sheet(wb, hoja(XLSX, arr, cab(arr), E, titulo), nombre);
    add('Resumen', resumen, `Órale Padre · ${etiqueta} · importes en euros. "Total TPV y web" = facturas propias (las de Last App las emite Last App; las de Uber y Glovo, la plataforma).`);
    add('Facturas emitidas', emitidas);
    add('Facturas con NIF', conNif);
    add('Por día', dias);
    add('Cierres de caja', cierres);
    add('Uber y Glovo', plataformas, 'Ventas brutas que pagan los clientes en la plataforma. Comisión y neto según lo que muestra cada plataforma (vacío si no lo da). La factura de la comisión la emite la plataforma.');
    add('Last App', lastapp, 'Ventas cobradas por Last App (facturadas con sus series). Sólo informativo: no son facturas de este sistema. IVA estimado al 10 %.');
    const archivo = `gestoria-orale-padre-${locales.length > 1 ? 'todos' : locales[0].id}-${diaISO(desde).slice(0, 7)}.xlsx`;
    XLSX.writeFile(wb, archivo);
    return { archivo, tickets: emitidas.length, facturas: conNif.length, delivery: plataformas.length, lastapp: lastapp.length };
  }

  window.OP = window.OP || {};
  window.OP.paqueteGestoria = paquete;
})();
