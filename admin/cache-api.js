/* ÓRALE PADRE · admin · caché de lecturas
   Sólo en el Admin (TPV y Comandas no lo cargan). Las secciones piden muchas veces lo mismo (carta, costes,
   ventas, delivery…) al entrar, al volver y entre ellas (Panel, Salud, Evolución): aquí se guarda cada lectura
   en memoria y se reutiliza. Dos peticiones iguales a la vez comparten la misma respuesta.
   · Datos que casi no cambian (carta, costes, local, escandallos, ajustes, documentos…): 10 minutos.
   · Lo demás: 10 minutos si el periodo ya terminó y 1 minuto si incluye hoy (ventas en curso).
   · Cualquier escritura (guardar, borrar, cambiar…) vacía la caché, para no enseñar nada viejo después de un cambio.
   Recargar la página también la vacía. */
(function () {
  'use strict';
  const api = window.OP && window.OP.api; if (!api) return;
  const LECTURAS = new Set(['carta', 'local', 'mesas', 'agotados', 'ticketsEntre', 'facturasEntre', 'deliveryEntre', 'deliveryMensual', 'informesDiarios',
    'resumenesDelivery', 'docs', 'costes', 'ajustesDelivery', 'costesEscandallo', 'escandallosDetalle', 'analisisDiario', 'pedidosEntre', 'cuentasEntre',
    'ventasImportadasEntre', 'productosImportados', 'promociones', 'staffDelLocal', 'usuariosEquipo', 'googleFichas', 'googleResenas', 'resenas',
    'enlacesResenas', 'informeEmpleados', 'equipo', 'listarClientes', 'reservasEntre', 'cateringPeticiones', 'cierres', 'diasEspeciales']);
  const ESTABLES = new Set(['carta', 'local', 'mesas', 'docs', 'costes', 'ajustesDelivery', 'costesEscandallo', 'escandallosDetalle', 'promociones',
    'staffDelLocal', 'usuariosEquipo', 'equipo', 'enlacesResenas', 'googleFichas', 'diasEspeciales']);
  // Lecturas que no deben vaciar la caché aunque no estén en la lista (sesión y consultas sueltas)
  const NEUTRAS = new Set(['sesion', 'modo', 'clienteActual', 'estadoPedido', 'turnoActual', 'ultimoCierre', 'resumenCaja', 'cuentasAbiertas', 'pedidosDelDia', 'ticketsDelDia', 'movimientosCaja', 'auditoria', 'historialCliente', 'ticketPorRef', 'verReserva', 'horasReserva', 'mesaQR', 'estadoPagoMesa', 'localesConPedidos']);
  const C = new Map();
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
        const p = Promise.resolve(fn.apply(api, args));
        C.set(k, { p, t: Date.now(), ttl: ttl(m, args) });
        p.catch(() => C.delete(k));
        return p;
      };
    } else if (!NEUTRAS.has(m)) {
      api[m] = function (...args) { C.clear(); if (window.OP.limpiarSerie) window.OP.limpiarSerie(); return fn.apply(api, args); };
    }
  });
  window.OP.limpiarCache = () => { C.clear(); if (window.OP.limpiarSerie) window.OP.limpiarSerie(); };
})();
