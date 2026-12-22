/* ÓRALE PADRE · admin · caché de lecturas
   Sólo en el Admin (TPV y Comandas no lo cargan). Las secciones piden muchas veces lo mismo (carta, costes,
   ventas, delivery…) al entrar, al volver y entre ellas (Panel, Salud, Evolución): aquí se guarda cada lectura
   en memoria y se reutiliza. Dos peticiones iguales a la vez comparten la misma respuesta.
   · Datos que casi no cambian (carta, costes, local, escandallos, ajustes, documentos…): 10 minutos.
   · Lo demás: 10 minutos si el periodo ya terminó y 1 minuto si incluye hoy (ventas en curso).
   · Ventas (tickets, Last App, Uber y Glovo): se piden por meses y de todos los locales a la vez, y cada sección recorta
     en memoria su local y sus fechas. Antes cada pantalla hacía decenas de peticiones casi iguales.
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
  const NEUTRAS = new Set(['sesion', 'modo', 'clienteActual', 'estadoPedido', 'turnoActual', 'ultimoCierre', 'resumenCaja', 'cuentasAbiertas', 'pedidosDelDia', 'ticketsDelDia', 'movimientosCaja', 'auditoria', 'historialCliente', 'ticketPorRef', 'verReserva', 'horasReserva', 'mesaQR', 'estadoPagoMesa', 'localesConPedidos',
    'enCasaPedidos', 'escuchar', 'seguirPedido']);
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
  // ── Ventas por meses ───────────────────────────────────────────────────────────────────────────────────────────
  //    B guarda, por tipo y mes, una promesa con las filas de TODOS los locales. Un mes cerrado se guarda también en el
  //    navegador y se refresca por detrás; el mes en curso caduca al minuto si se mira hoy y a los 10 min si no.
  //    Las filas se comparten entre secciones: no hay que modificarlas, sólo leerlas.
  const B = new Map(); let epoca = 0;
  const MIN = 60000, dosC = n => String(n).padStart(2, '0');
  const mesDe = f => f.getFullYear() * 12 + f.getMonth(), iniMes = m => new Date(Math.floor(m / 12), m % 12, 1);
  const diaDe = f => `${f.getFullYear()}-${dosC(f.getMonth() + 1)}-${dosC(f.getDate())}`;
  const manana = () => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + 1); return x; };
  const porNum = (a, b) => a.numero - b.numero || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // Cómo se pide cada tipo entre dos meses (a incluido, b no) y a qué mes pertenece una fila.
  const instante = m => ({ pide: (a, b) => api0[m].call(api, null, iniMes(a).toISOString(), iniMes(b).toISOString()), mes: r => mesDe(new Date(r.fecha)) });
  const TIPOS = { ticketsEntre: instante('ticketsEntre'), ventasImportadasEntre: instante('ventasImportadasEntre'),
    deliveryEntre: { pide: (a, b) => api0.deliveryEntre.call(api, diaDe(iniMes(a)), diaDe(new Date(Math.floor(b / 12), b % 12, 0))), mes: r => +r.fecha.slice(0, 4) * 12 + (+r.fecha.slice(5, 7) - 1) } };
  const api0 = {}; Object.keys(TIPOS).concat('analisisDiario', 'productosImportados').forEach(m => { api0[m] = api[m]; });
  const claveP = (tipo, m) => `${MODO}|mes|${tipo}|${m}`;

  // Pide los meses de la lista (los seguidos, de dos en dos en la misma petición) y devuelve Map(mes → filas).
  async function pideMeses(tipo, meses) {
    const T = TIPOS[tipo], act = mesDe(new Date()), ep = epoca, out = new Map(), grupos = [];
    meses.forEach(m => { const g = grupos[grupos.length - 1]; if (g && g.length < 2 && g[g.length - 1] === m - 1 && m !== act) g.push(m); else grupos.push([m]); });
    await Promise.all(grupos.map(async g => {
      const filas = await T.pide(g[0], g[g.length - 1] + 1); g.forEach(m => out.set(m, []));
      filas.forEach(r => { const l = out.get(T.mes(r)); if (l) l.push(r); });
      if (ep === epoca) g.forEach(m => { if (m < act && out.get(m).length) guardaP(claveP(tipo, m), { v: out.get(m), t: Date.now() }); });
    }));
    return out;
  }
  async function traeMeses(tipo, meses) {
    const act = mesDe(new Date()), out = new Map(), faltan = [], viejos = [];
    // Los primeros días del mes todavía puede llegar el final del anterior: copia corta.
    const vida = m => m >= act ? 0 : m === act - 1 && new Date().getDate() <= 4 ? 10 * MIN : 3 * DIA;
    await Promise.all(meses.map(async m => { const g = vida(m) ? await leeP(claveP(tipo, m)) : null;
      if (g && Date.now() - g.t < vida(m)) { out.set(m, g.v); if (Date.now() - g.t > 10 * MIN) viejos.push(m); } else faltan.push(m); }));
    const orden = (a, b) => a - b;
    if (viejos.length) { const ep = epoca; pideMeses(tipo, viejos.sort(orden)).then(M => { if (ep === epoca) M.forEach((v, m) => B.set(tipo + m, { p: Promise.resolve(v), t: Date.now() })); }).catch(() => {}); }
    if (faltan.length) (await pideMeses(tipo, faltan.sort(orden))).forEach((v, m) => out.set(m, v));
    return out;
  }
  // Filas del tipo entre dos meses, ambos incluidos.
  function bloques(tipo, m1, m2, conHoy) {
    const act = mesDe(new Date()), faltan = [], P = []; m2 = Math.min(m2, act);
    const sirve = (m, h) => h && Date.now() - h.t < (m === act && conHoy ? MIN : 10 * MIN);
    for (let m = m1; m <= m2; m++) if (!sirve(m, B.get(tipo + m))) faltan.push(m);
    if (faltan.length) { const job = traeMeses(tipo, faltan);
      faltan.forEach(m => { const e = { p: job.then(M => M.get(m) || []), t: Date.now() }; B.set(tipo + m, e); e.p.catch(() => { if (B.get(tipo + m) === e) B.delete(tipo + m); }); }); }
    for (let m = m1; m <= m2; m++) P.push(B.get(tipo + m).p);
    return Promise.all(P).then(L => L.flat());
  }
  const MS = new WeakMap(), ms = r => { let t = MS.get(r); if (t === undefined) MS.set(r, t = Date.parse(r.fecha)); return t; };
  const TOPE = 36;   // más de tres años de golpe: petición directa
  ['ticketsEntre', 'ventasImportadasEntre'].forEach(tipo => {
    api[tipo] = async function (local, desde, hasta) {
      const a = new Date(desde), b = new Date(hasta); if (!(a < b)) return a >= b ? [] : api0[tipo].call(api, local, desde, hasta);
      const m1 = mesDe(a), m2 = mesDe(new Date(b - 1)); if (m2 - m1 > TOPE) return api0[tipo].call(api, local, desde, hasta);
      const hoy0 = manana(); hoy0.setDate(hoy0.getDate() - 1);
      const L = (await bloques(tipo, m1, m2, b > hoy0)).filter(r => { if (local && r.local !== local) return false; const t = ms(r); return t >= a && t < b; });
      return tipo === 'ticketsEntre' ? L.sort(porNum) : L;
    };
  });
  api.deliveryEntre = async function (desde, hasta) {
    const m = f => +f.slice(0, 4) * 12 + (+f.slice(5, 7) - 1); if (hasta < desde) return [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde + '') || !/^\d{4}-\d{2}-\d{2}$/.test(hasta + '') || m(hasta) - m(desde) > TOPE) return api0.deliveryEntre.call(api, desde, hasta);
    return (await bloques('deliveryEntre', m(desde), m(hasta), hasta >= hoy())).filter(r => r.fecha >= desde && r.fecha <= hasta);
  };

  // ── Ventana de tres meses (el actual y los dos anteriores) para el resumen por día y los productos de Last App:
  //    se pide entera una vez y se recorta. Lo más antiguo va directo, con la caché de siempre.
  const V = new Map(), iniV = () => diaDe(iniMes(mesDe(new Date()) - 2));
  const ventana = (k, conHoy, pide) => { const h = V.get(k); if (h && Date.now() - h.t < (conHoy ? MIN : 10 * MIN)) return h.p;
    const e = { p: Promise.resolve(pide()), t: Date.now() }; V.set(k, e); e.p.catch(() => { if (V.get(k) === e) V.delete(k); }); return e.p; };
  const esDia = f => /^\d{4}-\d{2}-\d{2}$/.test(f), diaM = f => esDia(f) ? f : new Date(f).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const directo = {};   // se rellena abajo con la versión normal con caché
  const VENTANAS = {
    analisisDiario: async (local, desde, hasta) => { const a = iniV(), z = diaDe(manana()); if (!esDia(desde) || !esDia(hasta) || desde < a) return directo.analisisDiario(local, desde, hasta);
      const L = await ventana('an|' + local + '|' + z, hasta >= z, () => api0.analisisDiario.call(api, local, a, z)); return L.filter(r => r.fecha >= desde && r.fecha < hasta); },
    productosImportados: async (local, desde, hasta) => { const a = iniV(), z = diaDe(manana()), d = diaM(desde), h = diaM(hasta); if (d < a) return directo.productosImportados(local, desde, hasta);
      const L = await ventana('pi|' + z, h >= z, () => api0.productosImportados.call(api, null, a, z)); return L.filter(r => (!local || r.local === local) && r.desde < h && r.hasta > d); } };

  const vacia = () => { epoca++; C.clear(); B.clear(); V.clear(); vaciaP(); if (window.OP.limpiarSerie) window.OP.limpiarSerie(); if (window.OP.limpiarCanales) window.OP.limpiarCanales(); };
  // Avisos en directo (pedido nuevo, cuenta cobrada…): lo de hoy se vuelve a pedir, el resto se conserva.
  if (typeof api.escuchar === 'function') { const f = api.escuchar; api.escuchar = (local, cb) => f.call(api, local, (...a) => {
    [...C.keys()].forEach(k => { if (/^(pedidosEntre|cuentasEntre|agotados|mesas|local)\|/.test(k)) C.delete(k); });
    B.delete('ticketsEntre' + mesDe(new Date())); [...V.keys()].forEach(k => { if (k.startsWith('an|')) V.delete(k); }); return cb(...a); }); }
  // Al entrar: se adelanta lo que usan casi todas las secciones, para que ya esté de camino cuando lo pidan.
  window.OP.precarga = ids => { const act = mesDe(new Date()), calla = p => Promise.resolve(p).catch(() => {});
    Object.keys(TIPOS).forEach(t => calla(bloques(t, act - 2, act, true)));
    if (api.ajustesDelivery) calla(api.ajustesDelivery());
    ids.forEach(id => { calla(api.carta(id)); calla(api.costes(id)); }); };

  Object.keys(api).forEach(m => {
    if (TIPOS[m]) return;   // ya resuelto por meses
    const fn = api[m]; if (typeof fn !== 'function') return;
    if (LECTURAS.has(m)) {
      const guarda = function (...args) {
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
      if (VENTANAS[m]) { directo[m] = guarda; api[m] = VENTANAS[m]; } else api[m] = guarda;
    } else if (!NEUTRAS.has(m)) {
      api[m] = function (...args) { vacia(); const v = fn.apply(api, args); return v && v.finally ? v.finally(vacia) : v; };   // antes y después: lo leído mientras se guardaba podía ser lo viejo
    }
  });
  window.OP.limpiarCache = vacia;
})();
