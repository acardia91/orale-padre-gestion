/* ÓRALE PADRE · admin · Pedidos (web para recoger + comandas de sala) */
(function () {
  'use strict';
  const { api, euros } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = d => new Date(d).toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  const dia = d => new Date(d).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit' });
  const ESTADO = { pendiente_pago: ['Esperando pago', ''], nuevo: ['Nuevo', 'rojo'], preparando: ['Preparando', ''], listo: ['Listo', 'verde'], entregado: ['Entregado', 'gris'], cancelado: ['Cancelado', 'gris'] };
  const PAGO = { local: 'Paga al recoger', efectivo: 'Efectivo', tarjeta: 'Tarjeta', stripe: 'Online' };
  let LOCAL, LOCALES = [], pedidos = [], dsg = null, rango = 'hoy', quitar = [], reloj = null;
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');

  function calcRango(r) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const d = new Date(hoy), h = new Date(hoy); h.setDate(h.getDate() + 1);
    if (r === 'ayer') { d.setDate(d.getDate() - 1); h.setDate(h.getDate() - 1); }
    if (r === '7') d.setDate(d.getDate() - 6);
    if (r === 'mes') d.setDate(1);
    return [d, h];
  }
  async function cargar() {
    document.querySelectorAll('[data-prango]').forEach(b => b.classList.toggle('b-ok', b.dataset.prango === rango));
    const [d, h] = calcRango(rango); const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    const res = await Promise.all(ids.map(id => api.pedidosEntre(id, d.toISOString(), h.toISOString()).then(ps => ps.map(p => ({ ...p, local: id }))).catch(() => [])));
    pedidos = res.flat().sort((a, b) => new Date(b.creado) - new Date(a.creado));
    pinta();
  }
  function filtrados() {
    const c = $('#pd-canal').value, e = $('#pd-estado').value;
    return pedidos.filter(p => (!c || p.canal === c) && (!e || (e === 'activos' ? ['nuevo', 'preparando', 'listo'].includes(p.estado) : p.estado === e)));
  }
  const VALE = p => !['cancelado', 'pendiente_pago'].includes(p.estado);
  function desglosa() {
    if (dsg) return dsg; const { crea, corte } = OP.desglose, f = p => p.creado, sum = ps => ps.filter(VALE).reduce((s, p) => s + p.total, 0);
    return dsg = crea({ el: '#pd-desglose', id: 'pedidos', titulo: 'Desglosa los pedidos', nota: 'Pulsa una fila y la lista enseña sólo esos. Los cancelados no suman en el importe.',
      dims: [corte.turno(f), corte.dia(f), { id: 'canal', n: 'Canal', de: p => p.canal === 'web' ? 'Web (para recoger)' : 'Sala' }, { id: 'cobro', n: 'Cobro', de: p => p.pagado ? PAGO[p.pago_metodo] || p.pago_metodo || 'Cobrado' : p.canal === 'sala' ? 'En la cuenta de la mesa' : 'Sin cobrar' },
        corte.importe(p => p.total), { id: 'local', n: 'Local', si: () => LOCAL === '*', de: p => nombreLocal(p.local) }],
      valor: sum, texto: euros,
      sub: ps => { const v = ps.filter(VALE).length, c = ps.filter(p => p.estado === 'cancelado').length; return `${v} ${v === 1 ? 'pedido' : 'pedidos'}${v ? ` · ${euros(Math.round(sum(ps) / v))} de media` : ''}${c ? ` · ${c} ${c === 1 ? 'cancelado' : 'cancelados'}` : ''}`; },
      alFiltrar: () => pinta() });
  }
  function pinta() {
    desglosa().pon(filtrados()); const ps = dsg.filtra(filtrados()); const vivos = ps.filter(p => !['cancelado', 'pendiente_pago'].includes(p.estado));
    const k = (t, v, s) => `<div class="kpi"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const sinCobrar = vivos.filter(p => p.canal === 'web' && !p.pagado);
    $('#pd-kpis').innerHTML = k('Pedidos', vivos.length, euros(vivos.reduce((s, p) => s + p.total, 0))) +
      k('Web (recoger)', vivos.filter(p => p.canal === 'web').length, euros(vivos.filter(p => p.canal === 'web').reduce((s, p) => s + p.total, 0))) +
      k('Sala', vivos.filter(p => p.canal === 'sala').length, euros(vivos.filter(p => p.canal === 'sala').reduce((s, p) => s + p.total, 0))) +
      k('En marcha', ps.filter(p => ['nuevo', 'preparando', 'listo'].includes(p.estado)).length, 'nuevos, preparando o listos') +
      k('Web sin cobrar', sinCobrar.length, sinCobrar.length ? euros(sinCobrar.reduce((s, p) => s + p.total, 0)) + ' se cobran al recoger' : '') +
      k('Cancelados', ps.filter(p => p.estado === 'cancelado').length);
    const varios = LOCAL === '*'; const multi = rango !== 'hoy' && rango !== 'ayer';
    $('#pd-lista').innerHTML = `<thead><tr><th>#</th>${varios ? '<th>Local</th>' : ''}<th>${multi ? 'Fecha' : 'Hora'}</th><th>Canal</th><th>Cliente / mesa</th><th>Productos</th><th class="num">Total</th><th>Pago</th><th>Estado</th></tr></thead><tbody>` +
      (ps.map(p => {
        const [et, ec] = ESTADO[p.estado] || [p.estado, ''];
        const prods = (p.lineas || []).map(l => `${l.cantidad}× ${esc(l.nombre)}`).join(', ');
        return `<tr data-pm="${p.id}" class="${p.estado === 'cancelado' ? 'apagado' : ''}">
          <td><b>${p.numero}</b></td>${varios ? `<td>${esc(nombreLocal(p.local))}</td>` : ''}
          <td>${multi ? dia(p.creado) + ' ' : ''}${hora(p.creado)}${p.canal === 'web' ? `<small>Recoge ${hora(p.recogida)}</small>` : ''}</td>
          <td>${p.canal === 'web' ? '<span class="tag">Web</span>' : '<span class="tag verde">Sala</span>'}</td>
          <td><b>${esc(p.canal === 'sala' ? p.mesa : p.cliente_nombre)}</b>${p.canal === 'web' && p.cliente_tel ? `<small>${esc(p.cliente_tel)}</small>` : ''}</td>
          <td style="max-width:320px"><small style="color:var(--tinta)">${prods}</small></td>
          <td class="num"><b>${euros(p.total)}</b></td>
          <td>${p.pagado ? `<span class="tag verde">${esc(PAGO[p.pago_metodo] || p.pago_metodo)}</span>` : p.canal === 'sala' ? '<small>En la cuenta</small>' : '<span class="tag rojo">Sin cobrar</span>'}</td>
          <td><span class="tag ${ec}">${et}</span></td></tr>`;
      }).join('') || `<tr><td colspan="9" class="nota">No hay pedidos en este periodo.</td></tr>`) + '</tbody>';
    const nuevos = pedidos.filter(p => p.estado === 'nuevo').length;
    $('#a-nuevos').hidden = !nuevos; $('#a-nuevos').textContent = nuevos;
  }
  // Cómo piden los clientes: todos los canales, últimos 28 días (no depende del periodo de la lista)
  let que = 'n', canalC = '';
  function claves() {
    const C = window.OP.claves; if (!C) return; C.locales(LOCALES); const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL], el = $('#pd-claves');
    const html = D => {
      const H = C.hallazgos(D), P = canalC ? D.peds.filter(p => p.canal === canalC) : D.peds, X = C.porCanal(D), U = C.umbral(P), t = P.map(p => p.total);
      const cortes = [0, 1000, 1500, 2000, 2500, 3000, 4000, 1e9], et = ['<10', '10', '15', '20', '25', '30', '40+'], h = et.map((_, i) => t.filter(v => v >= cortes[i] && v < cortes[i + 1]).length), top = h.indexOf(Math.max(...h));
      const rango = i => i === 0 ? 'menos de 10 €' : i === 6 ? '40 € o más' : `de ${cortes[i] / 100} a ${cortes[i + 1] / 100} €`, par = C.parejas(P).slice(0, 5);
      const seg = (g, v, n, a) => `<button type="button" data-pdc="${g}|${v}" class="${a === v ? 'activa' : ''}" aria-pressed="${a === v}">${n}</button>`;
      return `<div class="cv-cab"><div><h2>Cómo piden tus clientes</h2><p class="nota">${C.pie(D)} · sala, web, Uber y Glovo</p></div><div class="ev-seg" role="group" aria-label="Canal">${seg('c', '', 'Todo', canalC)}${Object.keys(X).map(c => seg('c', c, { local: 'Local', uber: 'Uber', glovo: 'Glovo' }[c], canalC)).join('')}</div></div>
        <div class="cv-fila"><div class="panel"><div class="panel-cab"><h2>Cuándo entran</h2><div class="ev-seg" role="group" aria-label="Qué mirar">${seg('q', 'n', 'Pedidos', que)}${seg('q', 'eur', 'Euros', que)}</div></div>${C.V.calor(C.mapa(D, que, canalC), que)}</div>
          <div class="panel"><h2>Cuánto se gastan</h2><p class="nota">Lo más habitual es ${rango(top)}. El pedido típico es de ${euros(Math.round(C.mediana(t)))}.</p><div class="cv-histo">${C.V.barras(h, et, top, (v, i) => `${v} pedidos ${rango(i)} (${C.p1(C.pc(v, t.length))} %)`)}</div><p class="nota">Euros por pedido, con IVA${U && U.n ? ` · a ${U.n} les faltaron menos de 5 € para llegar a ${U.T / 100} €` : ''}</p></div></div>
        <div class="cv-fila"><div class="panel"><h2>Qué se pide junto</h2><p class="nota">Veces que salen en el mismo pedido</p>${par.length ? C.V.linea(par.map(x => ({ n: C.corto(x.a, 22) + ' + ' + C.corto(x.b, 22), v: x.v, s: `${Math.round(x.pct)} de cada 100 que piden ${C.esc(C.corto(x.a, 26))} añaden el otro` })), v => v).replace('cv-lineas', 'cv-lineas ancha') : '<p class="nota">Aún no hay parejas que se repitan lo suficiente.</p>'}</div>
          <div class="panel"><h2>Cada canal, un cliente distinto</h2><div class="cv-canales">${Object.entries(X).map(([c, x]) => `<div><b><i style="background:${C.CANAL[c][1]}"></i>${C.CANAL[c][0]}</b><dl><dt>Pedidos</dt><dd>${C.num(x.n)}</dd><dt>Ticket medio</dt><dd>${euros(Math.round(x.tm))}</dd><dt>Productos por pedido</dt><dd>${x.items == null ? '—' : C.p1(x.items)}</dd><dt>Se lleva una sola cosa</dt><dd>${x.uno == null ? '—' : Math.round(x.uno) + ' %'}</dd></dl></div>`).join('')}</div></div></div>
        ${C.tiras(H, 'pedidos')}${C.consejos(C.deSec(C.decisiones(D), 'pedidos', 2), 'Para subir el pedido medio')}`; };
    C.pinta(el, ids, 28, html);
    el.onclick = async e => { const b = e.target.closest('[data-pdc]'); if (!b) return; const [g, v] = b.dataset.pdc.split('|'); if (g === 'q') que = v; else canalC = v; el.innerHTML = html(await C.datos(ids, 28)); };
  }
  $('#pd-lista').addEventListener('click', e => {
    const tr = e.target.closest('[data-pm]'); if (!tr) return;
    const p = pedidos.find(x => x.id === tr.dataset.pm); if (!p) return;
    const [et] = ESTADO[p.estado] || [p.estado];
    $('#dpd-titulo').textContent = `Pedido #${p.numero} · ${p.canal === 'web' ? 'Web' : esc(p.mesa)}`;
    $('#dpd-cuerpo').innerHTML = `
      <div class="kpis" style="margin-top:0">
        <div class="kpi"><small>Estado</small><b style="font-size:18px">${et}</b></div>
        <div class="kpi"><small>Total</small><b style="font-size:18px">${euros(p.total)}</b><span>${p.pagado ? 'Pagado · ' + esc(PAGO[p.pago_metodo] || p.pago_metodo) : 'Sin cobrar'}</span></div>
        <div class="kpi"><small>${p.canal === 'web' ? 'Recogida' : 'Marchado'}</small><b style="font-size:18px">${hora(p.canal === 'web' ? p.recogida : p.creado)}</b><span>${dia(p.creado)} · ${esc(nombreLocal(p.local))}</span></div>
      </div>
      ${p.canal === 'web' ? `<p style="margin:14px 0 0"><b>${esc(p.cliente_nombre)}</b> · <a href="tel:${esc(p.cliente_tel)}">${esc(p.cliente_tel)}</a>${p.cliente_email ? ' · ' + esc(p.cliente_email) : ''}</p>` : ''}
      <ul class="det-lineas" style="margin-top:12px">${(p.lineas || []).map(l => `<li><span><b>${l.cantidad}×</b> ${esc(l.nombre)}
        ${(l.opciones || []).map(o => `<small>+ ${esc(o.nombre)}</small>`).join('')}${l.nota ? `<small>“${esc(l.nota)}”</small>` : ''}</span><span>${euros(l.unitario * l.cantidad)}</span></li>`).join('')}</ul>
      ${p.notas ? `<p class="aviso" style="background:var(--oro-cl);color:#6b4a07;border-color:#F1E2C2">📝 ${esc(p.notas)}</p>` : ''}
      ${p.motivo_cancel ? `<p class="aviso">Cancelado: ${esc(p.motivo_cancel)}</p>` : ''}
      <p class="nota" style="margin-top:14px">Para cobrar o entregar, usa el TPV (apartado "Para recoger") o la pantalla de comandas.</p>`;
    $('#dlg-pedido').showModal();
  });
  $('#pd-canal').onchange = pinta; $('#pd-estado').onchange = pinta;
  document.querySelectorAll('[data-prango]').forEach(b => b.onclick = () => { rango = b.dataset.prango; cargar(); });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.pedidos = {
    todos: true,
    async init(local, locales) {
      LOCAL = local; LOCALES = locales || [];
      await cargar(); claves();
      // En vivo: cambios en pedidos de los locales visibles + repaso cada 30 s por si se cae la conexión.
      const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
      quitar = ids.map(id => api.escuchar(id, () => { clearTimeout(reloj); reloj = setTimeout(cargar, 400); }));
      setInterval(cargar, 30000);
    },
    mostrar() { claves(); return cargar(); },
  };
})();
