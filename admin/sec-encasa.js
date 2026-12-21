/* ÓRALE PADRE · admin · Órale en casa
   Pedidos de la caja de tacos para montar en casa (web /en-casa), con envío refrigerado 24/48 h a la península.
   · Hoja de producción por día de SALIDA (la víspera de la entrega): bolsas de 360 g de cada carne, tortillas, guacamole, salsas…
   · Lista de pedidos con su estado (pendiente de pago → pagado → confirmado → enviado → entregado).
   · Hoja de envío por pedido para imprimir y meter en la caja.
   Datos: pedidos_en_casa vía en_casa_pedidos() / en_casa_estado() (SQL 98, sólo encargados). */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Mismo contenido por BOLSA de 360 g que en /en-casa/index.html (CONFIG.porKg). Si se cambia allí, cambiarlo aquí.
  // Desde SQL 99, caja_kg / proteinas / extras.kg cuentan bolsas de 360 g, no kilos.
  const POR_KG = { tortillas: 12, guacamole: 100, cebolla: 60, limas: 1 };
  const BOLSA = 360;
  const SALSA_DE = { cochinita: 'Salsa verde', pastor: 'Mayo chipotle', butter: 'Mayo de coco' };   // la que trae cada bolsa
  const EXTRA = { tortillas: 12, guaca: 300 };
  const CARNES = { cochinita: 'Cochinita pibil', pastor: 'Pollo al pastor', butter: 'Butter chicken' };
  const ESTADOS = {
    pendiente_pago: ['Falta el pago', 'gris'], pagado: ['Pagado · por confirmar', 'oro'], confirmado: ['Confirmado', 'azul'],
    enviado: ['Enviado', 'azul'], entregado: ['Entregado', 'verde'], caducado: ['Sin pagar (caducado)', 'gris'],
    cancelado: ['Cancelado', 'rojo'], error: ['Error en el cobro', 'rojo'],
  };
  const ACTIVOS = ['pagado', 'confirmado', 'enviado', 'error'];   // los que hay que preparar o vigilar

  let LISTA, VER = 'activos', ABIERTO = null;

  const dia = f => new Date(f + 'T12:00');
  const fecha = (f, o = { weekday: 'short', day: 'numeric', month: 'short' }) => f ? dia(f).toLocaleDateString('es-ES', o) : '—';
  const salida = f => { const d = dia(f); d.setDate(d.getDate() - 1); return d.toLocaleDateString('sv-SE'); };
  const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const gr = g => g >= 1000 ? (g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' kg' : g + ' g';

  // Salsas de un pedido: { n: total, lista: ['3 Salsa verde', …], cuenta: {nombre: n} }
  function salsas(p) {
    const cuenta = {};
    Object.entries(p.proteinas || {}).forEach(([id, v]) => { if (+v && SALSA_DE[id]) cuenta[SALSA_DE[id]] = (cuenta[SALSA_DE[id]] || 0) + +v; });
    (p.salsas || []).forEach(s => cuenta[s] = (cuenta[s] || 0) + 1);
    const n = Object.values(cuenta).reduce((s, v) => s + v, 0);
    return { n, cuenta, lista: Object.entries(cuenta).map(([s, v]) => `${v} ${s}`) };
  }
  const bolsas = v => `${v} ${v === 1 ? 'bolsa' : 'bolsas'}`;

  // Lo que lleva un pedido (mismas cuentas que la web)
  function contenido(p) {
    const ex = p.extras || {}, kg = (p.caja_kg || 0) + (+ex.kg || 0);
    const por = salsas(p);
    return {
      kg, carnes: p.proteinas || {},
      tortillas: kg * POR_KG.tortillas + (+ex.tortillas || 0) * EXTRA.tortillas,
      guacamole: kg * POR_KG.guacamole + (+ex.guaca || 0) * EXTRA.guaca,
      cebolla: kg * POR_KG.cebolla, limas: kg * POR_KG.limas,
      salsas: por.n, elegidas: por.lista,   // una por bolsa (la de su sabor) + las extra
    };
  }

  async function cargar() {
    $('#ec-error').hidden = true;
    try {
      const d = new Date(); d.setDate(d.getDate() - 120);
      LISTA = await api.enCasaPedidos(d.toLocaleDateString('sv-SE'));
    } catch (ex) { $('#ec-error').textContent = mensajeError(ex); $('#ec-error').hidden = false; LISTA = []; }
    pinta();
  }

  function pinta() {
    if (LISTA === null) {
      $('#ec-cuerpo').innerHTML = `<div class="panel"><p class="nota">Todavía no está creada la tabla de pedidos de «Órale en casa» (SQL 98). En cuanto se aplique, los pedidos de
        <a href="/en-casa/" target="_blank" rel="noopener">oralepadre.com/en-casa</a> aparecen aquí solos.</p></div>`;
      return;
    }
    const h = hoy(), mes = h.slice(0, 7);
    const cobrados = LISTA.filter(p => p.pagado && !['cancelado'].includes(p.estado));
    const porPreparar = LISTA.filter(p => ['pagado', 'confirmado'].includes(p.estado));
    const sinConfirmar = LISTA.filter(p => p.estado === 'pagado');
    const errores = LISTA.filter(p => p.estado === 'error');
    const delMes = cobrados.filter(p => String(p.pagado).slice(0, 7) === mes);
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const prox = porPreparar.map(p => salida(p.fecha_entrega)).filter(s => s >= h).sort()[0];

    let html = `<div class="pks">
      ${k('pk-hero', 'Por preparar', porPreparar.length, `${porPreparar.reduce((s, p) => s + contenido(p).kg, 0)} bolsas de carne en total`)}
      ${k('', 'Sin confirmar al cliente', sinConfirmar.length, sinConfirmar.length ? 'Pagados: escríbeles para confirmar la entrega' : 'Todo al día')}
      ${k('', 'Próxima salida', prox ? fecha(prox) : '—', prox ? `${porPreparar.filter(p => salida(p.fecha_entrega) === prox).length} cajas` : 'Ninguna pendiente')}
      ${k('', 'Cobrado este mes', euros(delMes.reduce((s, p) => s + (p.importe_pagado_cent || p.total_cent), 0)), `${delMes.length} cajas`)}</div>`;
    if (errores.length) html += `<p class="aviso" role="alert">Hay ${errores.length} ${errores.length === 1 ? 'pedido' : 'pedidos'} con error en el cobro (lo cobrado no coincide con el pedido). Revísalo en Stripe y, si hace falta, devuelve la diferencia.</p>`;

    // Hoja de producción por día de salida
    const dias = {};
    porPreparar.forEach(p => { const s = salida(p.fecha_entrega); (dias[s] = dias[s] || []).push(p); });
    const orden = Object.keys(dias).sort();
    html += `<div class="panel"><div class="panel-cab"><h2>Qué preparar cada día</h2>${orden.length ? '<button class="b b-mini" type="button" id="ec-imp-prod">Imprimir</button>' : ''}</div>
      ${orden.length ? `<p class="nota">Se prepara y sale la víspera de la entrega, antes de las 12:00. Solo cuenta los pedidos pagados (pagado o confirmado).</p><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Sale</th><th class="num">Cajas</th>${Object.values(CARNES).map(n => `<th class="num">${n}</th>`).join('')}<th class="num">Tortillas</th><th class="num">Guacamole</th><th class="num">Cebolla</th><th class="num">Limas</th><th>Salsas</th></tr></thead><tbody>
        ${orden.map(s => { const ps = dias[s]; const t = suma(ps);
          return `<tr${s < h ? ' class="rt-mal"' : ''}><td><b>${fecha(s)}</b><small>entrega ${fecha(ps[0].fecha_entrega)}${s < h ? ' · ¡ya debería haber salido!' : ''}</small></td><td class="num">${ps.length}</td>
            ${Object.keys(CARNES).map(c => `<td class="num">${t.carnes[c] ? `<b>${bolsas(t.carnes[c])}</b>` : '—'}</td>`).join('')}
            <td class="num">${t.tortillas}</td><td class="num">${gr(t.guacamole)}</td><td class="num">${gr(t.cebolla)}</td><td class="num">${t.limas}</td>
            <td><small>${t.salsas} botes${Object.keys(t.elegidas).length ? ': ' + Object.entries(t.elegidas).map(([n, v]) => `${esc(n)} ${v}`).join(', ') : ''}</small></td></tr>`; }).join('')}</tbody></table></div>`
      : '<p class="nota">No hay cajas pagadas pendientes de salir.</p>'}</div>`;

    // Lista de pedidos
    const filtro = { activos: p => ACTIVOS.includes(p.estado), todos: () => true, sinpagar: p => ['pendiente_pago', 'caducado'].includes(p.estado), hechos: p => ['entregado', 'cancelado'].includes(p.estado) }[VER];
    const filas = LISTA.filter(filtro).sort((a, b) => String(a.fecha_entrega).localeCompare(String(b.fecha_entrega)) || a.numero - b.numero);
    const tab = (v, t) => `<button type="button" class="b b-mini${VER === v ? ' b-ok' : ''}" data-ecver="${v}">${t}</button>`;
    html += `<div class="panel"><div class="panel-cab"><h2>Pedidos</h2><div class="cab-acc">${tab('activos', 'En curso')}${tab('sinpagar', 'Sin pagar')}${tab('hechos', 'Entregados y cancelados')}${tab('todos', 'Todos')}</div></div>
      ${filas.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Nº</th><th>Entrega</th><th>Cliente</th><th>Destino</th><th>Caja</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody>
        ${filas.map(p => { const c = contenido(p); const [n, col] = ESTADOS[p.estado] || [p.estado, 'gris'];
          const carnes = Object.entries(c.carnes).filter(([, v]) => v).map(([id, v]) => `${bolsas(v)} ${CARNES[id] || id}`).join(' · ');
          return `<tr><td><b>#${p.numero}</b><small>${new Date(p.creado).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</small></td>
            <td><b>${fecha(p.fecha_entrega)}</b><small>sale ${fecha(salida(p.fecha_entrega))}</small></td>
            <td><b>${esc(p.nombre)}</b><small><a href="tel:${esc(p.telefono)}">${esc(p.telefono)}</a> · <a href="mailto:${esc(p.email)}">${esc(p.email)}</a></small></td>
            <td>${esc(p.poblacion)}<small>${esc(p.cp)}</small></td>
            <td><b>${p.personas} pers. · ${bolsas(c.kg)}</b><small>${esc(carnes)}</small></td>
            <td class="num"><b>${euros(p.total_cent)}</b><small>${p.pagado ? 'cobrado ' + euros(p.importe_pagado_cent || p.total_cent) : 'sin cobrar'}</small></td>
            <td><span class="tag ${col}">${esc(n)}</span><br><select data-ecestado="${esc(p.id)}" aria-label="Cambiar estado del pedido ${p.numero}">${Object.entries(ESTADOS).map(([v, [t]]) => `<option value="${v}"${p.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
            <td class="ct-acc"><button class="b b-mini" type="button" data-ecabre="${esc(p.id)}">${ABIERTO === p.id ? 'Cerrar' : 'Ver'}</button><button class="b b-mini" type="button" data-ecimp="${esc(p.id)}">Hoja de envío</button></td></tr>
            ${ABIERTO === p.id ? `<tr><td colspan="8">${detalle(p, c)}</td></tr>` : ''}`; }).join('')}</tbody></table></div>`
      : `<p class="nota">${VER === 'activos' ? 'No hay pedidos en curso.' : 'No hay pedidos en esta lista.'}</p>`}
      <p class="nota">Página para clientes: <a href="/en-casa/" target="_blank" rel="noopener">oralepadre.com/en-casa</a>. Un pedido «Falta el pago» que no se paga en unos 30 min pasa solo a «Sin pagar (caducado)».</p></div>`;
    $('#ec-cuerpo').innerHTML = html;
  }

  function suma(ps) {
    const t = { carnes: {}, tortillas: 0, guacamole: 0, cebolla: 0, limas: 0, salsas: 0, elegidas: {} };
    ps.forEach(p => { const c = contenido(p);
      Object.entries(c.carnes).forEach(([k, v]) => t.carnes[k] = (t.carnes[k] || 0) + (+v || 0));
      ['tortillas', 'guacamole', 'cebolla', 'limas', 'salsas'].forEach(k => t[k] += c[k]);
      Object.entries(salsas(p).cuenta).forEach(([s, v]) => t.elegidas[s] = (t.elegidas[s] || 0) + v); });
    return t;
  }

  function detalle(p, c) {
    const ex = p.extras || {};
    const extras = [ex.kg && `${bolsas(ex.kg)} extra`, ex.tortillas && `${ex.tortillas} paq. tortillas`, ex.guaca && `${ex.guaca} guacamole extra`, ex.salsa && `${ex.salsa} salsas extra`].filter(Boolean).join(' · ') || 'Sin extras';
    return `<div class="mk-tipos">
      <div class="mk-tipo"><b>Dirección de entrega</b><p>${esc(p.direccion)}<br>${esc(p.cp)} ${esc(p.poblacion)}</p>${p.notas ? `<p><b>Notas:</b> ${esc(p.notas)}</p>` : ''}</div>
      <div class="mk-tipo"><b>Contenido</b><ul>${Object.entries(c.carnes).filter(([, v]) => v).map(([id, v]) => `<li>${bolsas(v)} de ${BOLSA} g · ${CARNES[id] || id}</li>`).join('')}
        <li>${c.tortillas} tortillas · ${gr(c.guacamole)} guacamole</li><li>${gr(c.cebolla)} cebolla encurtida · ${c.limas} limas</li>
        <li>${c.salsas} botes de salsa${c.elegidas.length ? ': ' + c.elegidas.map(esc).join(', ') : ''}</li><li>${extras}</li></ul></div>
      <div class="mk-tipo"><b>Importe</b><p>Envío ${p.envio_cent ? euros(p.envio_cent) : 'gratis'} · total ${euros(p.total_cent)}${p.total_web_cent && p.total_web_cent !== p.total_cent ? ` <span class="tag rojo">en la web vio ${euros(p.total_web_cent)}</span>` : ''}</p>
        <p>${p.pagado ? `Pagado el ${new Date(p.pagado).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Sin pagar'}${p.error ? ` · <b>${esc(p.error)}</b>` : ''}</p></div></div>`;
  }

  function imprime(ps, titulo, cuerpo) {
    const w = window.open('', '_blank'); if (!w) { alert('Permite las ventanas emergentes para imprimir.'); return; }
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
      body{font:14px/1.45 -apple-system,Helvetica,Arial,sans-serif;color:#241A1C;margin:0}
      .hoja{max-width:720px;margin:24px auto;padding:0 24px;page-break-after:always}.hoja:last-child{page-break-after:auto}
      header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #7C2430;padding-bottom:10px}h1{font-size:22px;margin:0;color:#7C2430}
      .k{color:#7A6A6D;font-size:11px;text-transform:uppercase;letter-spacing:.08em}.dir{font-size:20px;font-weight:700;margin:14px 0;border:2px solid #241A1C;padding:14px}
      table{width:100%;border-collapse:collapse;margin:12px 0}td,th{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}th{font-size:11px;text-transform:uppercase;color:#7A6A6D}
      .chk{width:22px}.chk::before{content:'☐';font-size:18px}footer{margin-top:18px;font-size:12px;color:#7A6A6D}@media print{.hoja{margin:12mm auto}}</style></head><body>
      ${cuerpo}<script>setTimeout(function(){print()},400)<\/script></body></html>`);
    w.document.close();
  }

  function hojaEnvio(p) {
    const c = contenido(p), ex = p.extras || {};
    const linea = t => `<tr><td class="chk"></td><td>${t}</td></tr>`;
    return `<div class="hoja"><header><div><div class="k">Órale en casa · hoja de envío</div><h1>Pedido #${p.numero} · ${p.personas} personas</h1></div><img src="${location.origin}/img/logo-tinta.png" alt="Órale Padre" width="90"></header>
      <p><span class="k">Entrega</span><br><b>${fecha(p.fecha_entrega, { weekday: 'long', day: 'numeric', month: 'long' })}</b> · sale ${fecha(salida(p.fecha_entrega), { weekday: 'long', day: 'numeric', month: 'long' })} antes de las 12:00 · refrigerado</p>
      <div class="dir">${esc(p.nombre)}<br>${esc(p.direccion)}<br>${esc(p.cp)} ${esc(p.poblacion)}<br>Tel. ${esc(p.telefono)}</div>
      ${p.notas ? `<p><b>Notas del cliente:</b> ${esc(p.notas)}</p>` : ''}
      <table><thead><tr><th></th><th>Va en la caja</th></tr></thead><tbody>
        ${Object.entries(c.carnes).filter(([, v]) => v).map(([id, v]) => linea(`<b>${v} × ${BOLSA} g ${CARNES[id] || id}</b> (al vacío)`)).join('')}
        ${linea(`${c.tortillas} tortillas de maíz`)}${linea(`${gr(c.guacamole)} de guacamole`)}${linea(`${gr(c.cebolla)} de cebolla encurtida`)}${linea(`${c.limas} limas`)}
        ${linea(`${c.salsas} botes de salsa${c.elegidas.length ? ': ' + c.elegidas.map(esc).join(', ') : ''}`)}
        ${linea('Instrucciones para calentar y montar')}${linea('Placas de frío')}</tbody></table>
      <footer>Órale Padre · 661 018 380 · oralepadre.com/en-casa</footer></div>`;
  }

  function hojaProduccion() {
    const h = hoy(), dias = {};
    LISTA.filter(p => ['pagado', 'confirmado'].includes(p.estado)).forEach(p => { const s = salida(p.fecha_entrega); if (s >= h) (dias[s] = dias[s] || []).push(p); });
    return Object.keys(dias).sort().map(s => { const ps = dias[s], t = suma(ps);
      return `<div class="hoja"><header><div><div class="k">Órale en casa · producción</div><h1>Sale el ${fecha(s, { weekday: 'long', day: 'numeric', month: 'long' })}</h1></div><img src="${location.origin}/img/logo-tinta.png" alt="Órale Padre" width="90"></header>
        <p>${ps.length} cajas · entrega ${fecha(ps[0].fecha_entrega, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <table><tbody>${Object.keys(CARNES).filter(k => t.carnes[k]).map(k => `<tr><td class="chk"></td><td><b>${CARNES[k]}</b></td><td><b>${bolsas(t.carnes[k])} de ${BOLSA} g</b></td></tr>`).join('')}
          <tr><td class="chk"></td><td>Tortillas</td><td>${t.tortillas}</td></tr><tr><td class="chk"></td><td>Guacamole</td><td>${gr(t.guacamole)}</td></tr>
          <tr><td class="chk"></td><td>Cebolla encurtida</td><td>${gr(t.cebolla)}</td></tr><tr><td class="chk"></td><td>Limas</td><td>${t.limas}</td></tr>
          <tr><td class="chk"></td><td>Salsas</td><td>${t.salsas} botes${Object.keys(t.elegidas).length ? '<br><small>' + Object.entries(t.elegidas).map(([n, v]) => `${esc(n)}: ${v}`).join(' · ') + '</small>' : ''}</td></tr></tbody></table>
        <table><thead><tr><th></th><th>Caja</th><th>Cliente</th><th>Destino</th><th>Carne</th></tr></thead><tbody>${ps.map(p => `<tr><td class="chk"></td><td>#${p.numero} · ${p.personas} p.</td><td>${esc(p.nombre)}</td><td>${esc(p.cp)} ${esc(p.poblacion)}</td><td>${Object.entries(p.proteinas || {}).filter(([, v]) => v).map(([id, v]) => `${v} ${CARNES[id] || id}`).join(', ')}</td></tr>`).join('')}</tbody></table></div>`; }).join('');
  }

  // ── Eventos ──
  const sec = () => document.querySelector('[data-sec="encasa"]');
  document.addEventListener('change', async e => {
    if (!sec() || !sec().contains(e.target)) return;
    const id = e.target.dataset.ecestado; if (!id) return;
    const p = LISTA.find(x => x.id === id); const antes = p.estado;
    if (e.target.value === 'cancelado' && p.pagado && !confirm(`El pedido #${p.numero} está cobrado. Si lo cancelas, recuerda devolver el dinero desde Stripe. ¿Cancelarlo?`)) { e.target.value = antes; return; }
    try { await api.enCasaEstado(id, e.target.value); p.estado = e.target.value; pinta(); } catch (ex) { e.target.value = antes; alert(mensajeError(ex)); }
  });
  document.addEventListener('click', e => {
    if (!sec() || !e.target.closest || !sec().contains(e.target)) return;
    const v = e.target.closest('[data-ecver]'); if (v) { VER = v.dataset.ecver; pinta(); return; }
    const a = e.target.closest('[data-ecabre]'); if (a) { ABIERTO = ABIERTO === a.dataset.ecabre ? null : a.dataset.ecabre; pinta(); return; }
    const i = e.target.closest('[data-ecimp]'); if (i) { const p = LISTA.find(x => x.id === i.dataset.ecimp); imprime([p], `Envío #${p.numero}`, hojaEnvio(p)); return; }
    if (e.target.closest('#ec-imp-prod')) { imprime([], 'Producción Órale en casa', hojaProduccion() || '<div class="hoja"><p>Nada que preparar.</p></div>'); return; }
    if (e.target.closest('#ec-recargar')) { cargar(); }
  });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.encasa = { todos: true, async init() { await cargar(); }, mostrar: () => cargar() };
})();
