/* ÓRALE PADRE · admin · caché de lecturas
   Sólo en el Admin (TPV y Comandas no lo cargan). Las secciones piden muchas veces lo mismo (carta, costes,
   ventas, delivery…) al entrar, al volver y entre ellas (Panel, Salud, Evolución): aquí se guarda cada lectura
   en memoria y se reutiliza. Dos peticiones iguales a la vez comparten la misma respuesta.
   · Datos que casi no cambian (carta, costes, local, escandallos, ajustes, documentos…): 10 minutos.
   · Lo demás: 10 minutos si el periodo ya terminó y 1 minuto si incluye hoy (ventas en curso).
   · Cualquier escritura (guardar, borrar, cambiar…) vacía la caché, para no enseñar nada viejo después de un cambio.
   Recargar la página vacía la memoria, pero no la copia del navegador (ver abajo). */
(function () {
  'use strict';
  const api = window.OP && window.OP.api; if (!api) return;
  // Los mensajes de error comunes están escritos para el cliente que pide («…enviar el pedido… llámanos»): aquí se dice otra cosa.
  const msg = window.OP.mensajeError; if (msg) window.OP.mensajeError = e => { const m = msg(e); return /enviar el pedido/i.test(m) ? 'No se ha podido completar. Comprueba la conexión y vuelve a intentarlo.' : m; };
  const LECTURAS = new Set(['carta', 'local', 'mesas', 'agotados', 'ticketsEntre', 'facturasEntre', 'deliveryEntre', 'deliveryMensual', 'informesDiarios',
    'resumenesDelivery', 'docs', 'costes', 'ajustesDelivery', 'costesEscandallo', 'escandallosDetalle', 'analisisDiario', 'pedidosEntre', 'cuentasEntre',
    'ventasImportadasEntre', 'productosImportados', 'promociones', 'staffDelLocal', 'usuariosEquipo', 'googleFichas', 'googleResenas', 'resenas',
    'enlacesResenas', 'informeEmpleados', 'equipo', 'listarClientes', 'reservasEntre', 'cateringPeticiones', 'cierres', 'diasEspeciales']);
  const ESTABLES = new Set(['carta', 'local', 'mesas', 'docs', 'costes', 'ajustesDelivery', 'costesEscandallo', 'escandallosDetalle', 'promociones',
    'staffDelLocal', 'usuariosEquipo', 'equipo', 'enlacesResenas', 'googleFichas', 'diasEspeciales']);
  // Lecturas que no deben vaciar la caché aunque no estén en la lista (sesión y consultas sueltas)
  const NEUTRAS = new Set(['sesion', 'modo', 'clienteActual', 'estadoPedido', 'turnoActual', 'ultimoCierre', 'resumenCaja', 'cuentasAbiertas', 'pedidosDelDia', 'ticketsDelDia', 'movimientosCaja', 'auditoria', 'historialCliente', 'ticketPorRef', 'verReserva', 'horasReserva', 'mesaQR', 'estadoPagoMesa', 'localesConPedidos']);
  const C = new Map();
  // ── Segunda capa en el navegador (IndexedDB), para que al volver a entrar no se descargue todo otra vez:
  //    · periodos ya cerrados (todas las fechas antes de hoy): 6 h si acaban en los últimos 3 días (Uber, Glovo y Last App
  //      aún pueden completar ese día) y 3 días si son más antiguos;
  //    · datos estables (carta, costes…): se enseñan al momento si tienen menos de 30 min y se refrescan por detrás pasados 10;
  //      los documentos del Admin (proveedores, menús, presupuestos…) no se guardan aquí.
  //    Separado por modo (demo / real); se borra entero al guardar cualquier cosa y al salir.
  const MODO = /[?&]demo\b/.test(location.search) ? 'demo' : 'real';
  let dbp = null;
  const db = () => dbp || (dbp = new Promise(res => { try { const r = indexedDB.open('op-admin-cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('r');
    r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const idb = (modo, k, v) => db().then(d => new Promise(res => { if (!d) return res(null); try { const t = d.transaction('r', modo); const st = t.objectStore('r');
    const q = modo === 'readonly' ? st.get(k) : v === undefined ? st.clear() : st.put(v, k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }));
  const leeP = k => idb('readonly', k), guardaP = (k, v) => idb('readwrite', k, v), vaciaP = () => idb('readwrite', null);
  const DIA = 86400000;
  const persiste = (m, args) => {
    if (m === 'docs') return 0;                       // fichas y notas que se editan desde varios sitios: siempre frescas
    if (ESTABLES.has(m)) return 30 * 60000;          // carta, costes…: como mucho 30 min (y se refrescan por detrás pasados 10)
    const fechas = args.filter(a => typeof a === 'string' && /^\d{4}-\d{2}-\d{2}/.test(a)).map(a => a.slice(0, 10));
    if (!fechas.length || !fechas.every(f => f < hoy())) return 0;
    const ult = fechas.sort().pop(), reciente = (new Date(hoy()) - new Date(ult)) / DIA <= 3;
    // Delivery y Last App de los últimos días los cargan los agentes por la mañana (o a mano): copia corta, 10 min.
    if (reciente && TARDIOS.has(m)) return 10 * 60000;
    return reciente ? 6 * 3600000 : 3 * DIA;
  };
  const TARDIOS = new Set(['deliveryEntre', 'resumenesDelivery', 'deliveryMensual', 'ventasImportadasEntre', 'productosImportados', 'informesDiarios', 'analisisDiario']);
  const vacio = v => v == null || (Array.isArray(v) && v.length === 0);
  const hoy = () => new Date().toLocaleDateString('sv-SE');
  const ttl = (m, args) => {
    if (ESTABLES.has(m)) return 600000;
    const fechas = args.filter(a => typeof a === 'string' && /^\d{4}-\d{2}-\d{2}/.test(a)).map(a => a.slice(0, 10));
    return fechas.length && fechas.every(f => f < hoy()) ? 600000 : 60000;
  };
  Object.keys(api).forEach(m => {
    const fn = api[m]; if (typeof fn !== 'function') return;
    if (LECTURAS.has(m)) {
      api[m] = function (...args) {
        const k = m + '|' + JSON.stringify(args); const h = C.get(k);
        if (h && Date.now() - h.t < h.ttl) return h.p;
        const vida = persiste(m, args), kp = MODO + '|' + k;
        const fresco = () => Promise.resolve(fn.apply(api, args)).then(v => { if (vida && !vacio(v)) guardaP(kp, { v, t: Date.now() }); return v; });   // lo vacío no se guarda: puede llegar luego
        const p = !vida ? fresco() : leeP(kp).then(g => {
          if (!g || Date.now() - g.t > vida) return fresco();
          if (ESTABLES.has(m) && Date.now() - g.t > 600000) { const q = fresco(); C.set(k, { p: q, t: Date.now(), ttl: ttl(m, args) }); q.catch(() => {}); }
          return g.v; });
        C.set(k, { p, t: Date.now(), ttl: ttl(m, args) });
        p.catch(() => C.delete(k));
        return p;
      };
    } else if (!NEUTRAS.has(m)) {
      api[m] = function (...args) { C.clear(); vaciaP(); if (window.OP.limpiarSerie) window.OP.limpiarSerie(); if (window.OP.limpiarCanales) window.OP.limpiarCanales(); return fn.apply(api, args); };
    }
  });
  window.OP.limpiarCache = () => { C.clear(); vaciaP(); if (window.OP.limpiarSerie) window.OP.limpiarSerie(); if (window.OP.limpiarCanales) window.OP.limpiarCanales(); };
})();
