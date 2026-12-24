/* ÓRALE PADRE · admin · Rasca de Navidad
   Juego de www.oralepadre.com/rasca (Instagram) y del QR Navidad que se da en el local.
   Quién ha ganado qué (nombre, email y código), qué se ha canjeado, cuántos premios quedan y con qué probabilidad sale cada uno.
   Datos: rasca_panel(), rasca_guardar(), rasca_reenviar() (SQL 106 y 107, sólo encargados). */
(function () {
  'use strict';
  const { api, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LOCALES = { tomares: 'Tomares', 'san-luis': 'San Luis', remedios: 'Los Remedios', 'sevilla-este': 'Sevilla Este' };
  const local = l => LOCALES[l] || (l ? l.charAt(0).toUpperCase() + l.slice(1).replace(/-/g, ' ') : '—');
  const fecha = f => f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' }) : '—';
  const hora = f => new Date(f).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const n = x => Number(x || 0).toLocaleString('es-ES');
  let D = null, VER = 'todos', BUSCA = '';

  const estado = g => g.canjeado ? ['Canjeado', 'verde', fecha(g.canjeado) + ' · ' + local(g.canjeado_local)] : g.vale_hasta < hoy() ? ['Caducado', 'gris', ''] : ['Sin canjear', 'oro', 'Hasta el ' + fecha(g.vale_hasta + 'T12:00')];
  const pasa = g => (VER === 'todos' || (VER === 'canjeados' ? !!g.canjeado : VER === 'pendientes' ? !g.canjeado : VER === 'tomares' ? g.solo_tomares : g.email_estado !== 'enviado'))
    && (!BUSCA || ((g.nombre || '') + ' ' + (g.apellidos || '') + ' ' + g.email + ' ' + g.codigo + ' ' + g.premio).toLowerCase().includes(BUSCA));

  function pintaLista() {
    const l = D.ganadores.filter(pasa);
    $('#ra-lista').innerHTML = `<thead><tr><th>Quién</th><th>Premio</th><th>Código</th><th>De dónde</th><th>Estado</th><th></th></tr></thead><tbody>${l.slice(0, 300).map(g => { const e = estado(g);
      return `<tr><td><b>${esc([g.nombre, g.apellidos].filter(Boolean).join(' ') || g.email || 'Datos borrados')}</b>${g.nombre && g.email ? `<small>${esc(g.email)}</small>` : ''}<small>${fecha(g.reclamado)}, ${hora(g.reclamado)}${g.acepta_marketing ? ' · quiere promos' : ''}</small></td><td>${esc(g.premio)}</td><td><b>${esc(g.codigo)}</b></td>
        <td>${g.origen === 'local' ? 'QR en ' + esc(local(g.local)) : 'Redes'}</td><td><span class="tag ${e[1]}">${e[0]}</span>${e[2] ? `<small>${esc(e[2])}</small>` : ''}</td>
        <td>${g.email_estado === 'enviado' ? '<small>Email enviado</small>' : `<span class="tag ${g.email_estado === 'error' ? 'rojo' : 'gris'}">${g.email_estado === 'error' ? 'El email falló' : 'Email pendiente'}</span>`}${g.email && !g.canjeado ? `<button class="b b-mini" type="button" data-rareenvia="${esc(g.id)}">Reenviar</button>` : ''}</td></tr>`; }).join('')
      || `<tr><td colspan="6">${D.ganadores.length ? 'Nada con ese filtro.' : 'Todavía no ha jugado nadie. Cuando alguien rasque, sale aquí con sus datos y su premio.'}</td></tr>`}</tbody>`;
    $('#ra-cuantos').textContent = l.length > 300 ? `Se ven los 300 últimos de ${n(l.length)}. El CSV los lleva todos.` : '';
    document.querySelectorAll('[data-raver]').forEach(b => b.classList.toggle('activa', b.dataset.raver === VER));
  }
  function reparto() {
    const f = [...document.querySelectorAll('#ra-premios tr[data-pr]')], v = f.map(tr => tr.querySelector('[data-c=activo]').checked && tr.dataset.agotado !== '1' ? +tr.querySelector('[data-c=peso]').value || 0 : 0), t = v.reduce((a, b) => a + b, 0);
    let tom = 0; f.forEach((tr, i) => { const p = t ? v[i] / t * 100 : 0; tr.querySelector('.pc').textContent = (p < 1 ? p.toFixed(1) : Math.round(p)).toString().replace('.', ',') + ' %'; if (tr.dataset.tom === '1') tom += p; });
    $('#ra-tom').textContent = `Ahora mismo, ${Math.round(tom)} de cada 100 premios llevan a Tomares.`;
  }
  function pinta() {
    const a = D.ajustes, g = D.ganadores, can = g.filter(x => x.canjeado).length, abierto = a.activo && new Date(a.hasta) > new Date(), mal = g.filter(x => x.email_estado === 'error').length;
    $('#ra-cuerpo').innerHTML = `
      ${mal ? `<p class="aviso" role="alert">${mal === 1 ? 'Un email no ha salido' : mal + ' emails no han salido'}. Suele ser el saldo de Brevo: recárgalo y dale a Reenviar.</p>` : ''}
      <div class="kpis">
        <div class="kpi"><small>Han jugado</small><b>${n(D.jugadas)}</b><span>${n(g.length)} con sus datos</span></div>
        <div class="kpi"><small>Premios canjeados</small><b>${n(can)}</b><span>${g.length ? Math.round(can / g.length * 100) : 0} % de los recogidos</span></div>
        <div class="kpi"><small>Llevan a Tomares</small><b>${n(g.filter(x => x.solo_tomares).length)}</b><span>${n(g.filter(x => x.solo_tomares && x.canjeado).length)} ya han ido</span></div>
        <div class="kpi"><small>Quieren promos</small><b>${n(g.filter(x => x.acepta_marketing).length)}</b><span>Solo a estos se les puede escribir</span></div>
        <div class="kpi"><small>QR dados en el local</small><b>${n(D.pases)}</b><span>${n(D.pases_usados)} usados</span></div>
      </div>
      <div class="panel"><div class="panel-cab"><h2>Quién ha ganado</h2><button class="b b-mini" type="button" id="ra-csv">Descargar CSV</button></div>
        <div class="filtros"><input type="search" id="ra-busca" placeholder="Buscar nombre, email o código…" autocomplete="off" value="${esc(BUSCA)}">
          ${[['todos', 'Todos'], ['pendientes', 'Sin canjear'], ['canjeados', 'Canjeados'], ['tomares', 'Tomares'], ['email', 'Email sin enviar']].map(x => `<button class="b b-mini" type="button" data-raver="${x[0]}">${x[1]}</button>`).join('')}</div>
        <details class="nota"><summary>Canjear un código desde aquí</summary><p>En los locales con nuestro TPV se canjea en el botón Navidad. Usa esto solo si el local no lo tiene.</p>
          <div class="filtros"><input type="text" id="ra-cod" autocomplete="off" spellcheck="false" maxlength="14" placeholder="NAVI-" aria-label="Código"><select id="ra-local" aria-label="Local del canje">${Object.entries(LOCALES).map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select><button class="b b-mini" type="button" id="ra-canjea">Canjear</button></div><p id="ra-canjeado" role="status"></p></details>
        <div class="tabla-wrap"><table class="tabla" id="ra-lista"></table></div><p class="nota" id="ra-cuantos"></p></div>
      <div class="panel"><h2>Premios y probabilidad</h2><p class="nota" id="ra-tom"></p>
        <div class="tabla-wrap"><table class="tabla" id="ra-premios"><thead><tr><th>Premio</th><th>Sale</th><th>Peso</th><th>Máximo</th><th class="num">Dados</th><th class="num">Canjeados</th></tr></thead><tbody>${D.premios.map(p => { const ago = p.stock != null && p.rascados >= p.stock;
          return `<tr data-pr="${esc(p.id)}" data-tom="${p.solo_tomares ? 1 : 0}" data-agotado="${ago ? 1 : 0}"><td><label class="chk"><input type="checkbox" data-c="activo" ${p.activo ? 'checked' : ''}>${esc(p.nombre)}</label><small>${p.solo_tomares ? 'Solo Tomares' : 'Cualquier local'}${ago ? ' · agotado' : ''}</small></td>
          <td class="pc"></td><td><input type="number" min="0" step="0.1" data-c="peso" aria-label="Peso de ${esc(p.nombre)}" value="${+p.peso}" style="width:84px"></td><td><input type="number" min="0" step="1" data-c="stock" aria-label="Máximo de ${esc(p.nombre)}" value="${p.stock ?? ''}" placeholder="Sin tope" style="width:96px"></td><td class="num">${n(p.rascados)}</td><td class="num">${n(p.canjeados)}</td></tr>`; }).join('')}</tbody></table></div>
        <p class="nota">El peso decide lo fácil que es que salga: el doble de peso, el doble de veces. Al llegar al máximo, ese premio deja de salir solo.</p></div>
      <div class="panel"><h2>El juego</h2>
        <label class="chk"><input type="checkbox" id="ra-activo" ${a.activo ? 'checked' : ''}>Juego abierto</label>
        <p class="nota">${abierto ? 'Se puede jugar ahora.' : 'Ahora mismo no se puede jugar.'} Lo ganado se puede canjear aunque lo cierres.</p>
        <div class="filtros"><label>Se juega hasta el <input type="date" id="ra-hasta" style="min-width:0;width:100%" value="${new Date(a.hasta).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })}"></label>
          <label>Se canjea hasta el <input type="date" id="ra-canje" style="min-width:0;width:100%" value="${esc(a.canje_hasta)}"></label>
          <label>Jugadas por conexión <input type="number" min="1" max="20" id="ra-ip" value="${+a.max_ip}" style="min-width:0;width:100%"></label></div>
        <p class="nota">Cambiar la fecha de canje solo afecta a los premios que salgan desde ahora.</p>
        <button class="b b-ok" type="button" id="ra-guardar">Guardar premios y ajustes</button> <span class="nota" id="ra-ok" role="status"></span></div>`;
    pintaLista(); reparto();
  }
  async function cargar() {
    $('#ra-error').hidden = true;
    try { D = await api.rascaPanel(); if (!D) { $('#ra-cuerpo').innerHTML = '<div class="panel"><p>Falta activar el juego en la base de datos (SQL 106).</p></div>'; return; } pinta(); }
    catch (e) { $('#ra-error').textContent = mensajeError(e); $('#ra-error').hidden = false; }
  }
  // Fin del día en España, sin depender de la hora del ordenador
  const finDia = d => { const m = new Date(d + 'T12:00:00Z').toLocaleString('en-US', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }); return `${d}T23:59:59+0${+m - 12}:00`; };
  async function guardar(b) {
    b.disabled = true; $('#ra-ok').textContent = '';
    try {
      await api.rascaGuardar({ activo: $('#ra-activo').checked, hasta: finDia($('#ra-hasta').value), canje_hasta: $('#ra-canje').value, max_ip: +$('#ra-ip').value },
        [...document.querySelectorAll('#ra-premios tr[data-pr]')].map(tr => { const v = c => tr.querySelector(`[data-c=${c}]`); return { id: tr.dataset.pr, activo: v('activo').checked, peso: +v('peso').value || 0, stock: v('stock').value === '' ? null : +v('stock').value }; }));
      await cargar(); $('#ra-ok').textContent = 'Guardado.';
    } catch (e) { $('#ra-ok').textContent = mensajeError(e); } b.disabled = false;
  }
  function csv() {
    const c = x => { let s = String(x ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const f = [['Nombre', 'Apellidos', 'Email', 'Premio', 'Código', 'Origen', 'Fecha', 'Quiere promos', 'Vale hasta', 'Canjeado', 'Local del canje'], ...D.ganadores.filter(pasa).map(g => [g.nombre, g.apellidos, g.email, g.premio, g.codigo, g.origen === 'local' ? 'QR ' + local(g.local) : 'Redes', fecha(g.reclamado), g.acepta_marketing ? 'Sí' : 'No', g.vale_hasta, g.canjeado ? fecha(g.canjeado) : '', g.canjeado ? local(g.canjeado_local) : ''])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + f.map(x => x.map(c).join(';')).join('\r\n')], { type: 'text/csv' })); a.download = 'rasca-navidad.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const sec = () => document.querySelector('[data-sec="rasca"]');
  document.addEventListener('input', e => { if (!sec() || !sec().contains(e.target)) return; if (e.target.id === 'ra-busca') { BUSCA = e.target.value.trim().toLowerCase(); pintaLista(); } else if (e.target.closest('#ra-premios')) reparto(); });
  document.addEventListener('click', async e => {
    if (!sec() || !e.target.closest || !sec().contains(e.target)) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.raver) { VER = b.dataset.raver; pintaLista(); }
    else if (b.id === 'ra-recargar') cargar();
    else if (b.id === 'ra-csv') csv();
    else if (b.id === 'ra-canjea') { const o = $('#ra-canjeado'); b.disabled = true;
      try { const v = await api.rascaCanjear($('#ra-cod').value, $('#ra-local').value); const t = v.recien ? 'Canjeado: ' + v.nombre + '.' : ({ no_existe: 'Ese código no existe.', canjeado: 'Ya estaba canjeado.', aun_no: 'Todavía no vale: es para la próxima visita.', caducado: 'Está caducado.', otro_local: 'Ese premio solo vale en Tomares.' }[v.estado] || 'No se puede canjear.');
        if (v.recien) await cargar(); const d = $('#ra-canjeado'); d.closest('details').open = true; d.textContent = t; } catch (x) { o.textContent = mensajeError(x); } b.disabled = false; }
    else if (b.id === 'ra-guardar') guardar(b);
    else if (b.dataset.rareenvia) { b.disabled = true; b.textContent = 'Enviando…'; try { await api.rascaReenviar(b.dataset.rareenvia); b.textContent = 'Reenviado'; } catch (x) { b.disabled = false; b.textContent = 'Reenviar'; alert(mensajeError(x)); } }
  });
  window.ADMIN = window.ADMIN || {};
  window.ADMIN.rasca = { todos: true, async init() { await cargar(); }, mostrar: () => cargar() };
})();
