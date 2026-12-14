/* ÓRALE PADRE · admin · Escandallos
   Lee (sólo lectura) las recetas de app.oralepadre.com y las cruza con la carta y los costes de cada local.
   Lo único que guarda es el coste de cada producto de la carta (tabla costes_producto, como la ficha de Carta). */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const aCent = v => { const n = Math.round(parseFloat(String(v).replace(',', '.')) * 100); return isNaN(n) ? null : n; };
  const aEur = c => (c / 100).toFixed(2).replace('.', ',');
  const num = (n, d = 3) => String(Math.round(Number(n || 0) * 10 ** d) / 10 ** d).replace('.', ',');
  // Mismo emparejado por nombre que «Traer costes del escandallo» en Carta.
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/^(burro|burrito)\s+/, '').replace(/\s+x\s*\d+$/, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const ALIAS = { 'don hampi': 'don hampi butter', 'nude lady cochinita': 'nude cochinita', 'nude black chancho': 'nude chancho',
                  'tacos don pastor': 'tacos pollo pastor', 'tacos baby cochinita': 'tacos cochinita' };

  let LOCAL, recetas = [], carta = { productos: [], categorias: [] }, costes = {}, PCT = 30, abierto = null, vista = 'resumen';
  // Canal con el que se miran precio, food cost y margen: en Uber/Glovo el precio es más alto pero se paga comisión.
  let CANAL = 'local', PC = null, AJ = {};
  const NOMC = { local: 'Sala', uber: 'Uber Eats', glovo: 'Glovo' };
  // Comisión normal del canal (la de Delivery → Ajustes; 30 % si no está puesta). La carencia de Glovo no cuenta aquí:
  // el margen de un plato se mira con la comisión de siempre.
  const comDe = c => c === 'local' ? 0 : (Number((AJ[c] || {}).comision_pct) > 0 ? Number(AJ[c].comision_pct) : 30);

  async function cargar() {
    $('#es-error').hidden = true;
    let aj = {};
    [recetas, carta, costes, aj] = await Promise.all([
      api.escandallosDetalle().catch(e => { $('#es-error').textContent = 'No se han podido leer los escandallos: ' + mensajeError(e); $('#es-error').hidden = false; return []; }),
      api.carta(LOCAL), api.costes(LOCAL).catch(() => ({})), api.ajustesDelivery().catch(() => ({}))]);
    carta.productos = carta.productos || []; carta.categorias = carta.categorias || [];
    PCT = Number(aj.coste_pct_sin_detalle) > 0 ? Number(aj.coste_pct_sin_detalle) : 30; AJ = aj || {};
    PC = await window.OP.preciosCanal([LOCAL], 60).catch(() => null);
    pinta();
  }
  const porNombre = () => new Map(recetas.map(r => [norm(r.nombre), r]));
  const recetaDe = (p, mapa) => {
    const c = costes[p.id];
    if (c && /^escandallo: /.test(c.fuente || '')) { const n = c.fuente.slice(12); const r = recetas.find(x => x.nombre === n); if (r) return r; }
    const n = norm(p.nombre); return mapa.get(ALIAS[n] || n) || null;
  };
  const catDe = id => carta.categorias.find(c => (c.productos || []).includes(id));

  function filas() {
    const mapa = porNombre();
    const orden = carta.categorias.flatMap(c => c.productos || []);
    return carta.productos.filter(p => !p.oculto)
      .sort((a, b) => (orden.indexOf(a.id) + 1 || 1e6) - (orden.indexOf(b.id) + 1 || 1e6))
      .map(p => {
        const c = costes[p.id]; const r = recetaDe(p, mapa);
        let coste, fuente;
        if (c) { coste = c.coste; fuente = /^escandallo/.test(c.fuente || '') ? 'receta' : 'mano'; }
        else { coste = Math.round((p.precio || 0) / 1.1 * PCT / 100); fuente = 'estimado'; }
        // El coste no cambia de canal; el precio sí (el real cobrado en delivery, o el de sala × recargo medio).
        const pcn = PC ? PC.precioCanal(p.nombre, CANAL, p.precio || 0) : { cent: p.precio || 0, real: CANAL === 'local' };
        const com = comDe(CANAL);
        const base = pcn.cent / 1.1;
        const desfase = c && r && r.coste > 0 && fuente === 'receta' && Math.abs(r.coste - c.coste) >= 5;
        return { p, r, coste, fuente, fc: base ? coste * 100 / base : 0, margen: Math.round(base * (1 - com / 100) - coste), desfase, cat: catDe(p.id),
          precio: pcn.cent, precioReal: pcn.real, com };
      });
  }

  function pinta() {
    const F = filas();
    const n = t => F.filter(f => f.fuente === t).length;
    const conCoste = F.filter(f => f.fuente !== 'estimado');
    const fcMedio = conCoste.length ? conCoste.reduce((s, f) => s + f.fc, 0) / conCoste.length : 0;
    const k = (t, v, sub, cls) => `<div class="kpi ${cls || ''}"><small>${t}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
    $('#es-kpis').innerHTML =
      k('Productos en carta', F.length, `${recetas.length} recetas en app.oralepadre`) +
      k('Con coste de receta', n('receta'), `${n('mano')} con coste puesto a mano`) +
      k('Sin coste', n('estimado'), `se estiman al ${PCT} % del precio sin IVA`, n('estimado') ? 'alerta' : '') +
      k('Food cost medio' + (CANAL === 'local' ? '' : ' · ' + NOMC[CANAL]), conCoste.length ? `${num(fcMedio, 1)} %` : '—', CANAL === 'local' ? 'de los que tienen coste real (objetivo ≤ 30 %)' : `sobre el precio de ${NOMC[CANAL]}; además paga ${num(comDe(CANAL), 1)} % de comisión${CANAL === 'glovo' && AJ.glovo && AJ.glovo.sin_comision ? ' (sin contar la carencia a 0 %)' : ''}`);
    const sel = $('#es-canal'); if (sel) sel.innerHTML = `<span>Ver precios y márgenes de:</span>` + ['local', 'uber', 'glovo'].map(c => `<button type="button" class="b b-mini ${CANAL === c ? 'activa' : ''}" data-escanal="${c}">${NOMC[c]}</button>`).join('') +
      (CANAL !== 'local' && PC ? `<small class="nota">${esc(window.OP.textoRecargo(PC))}. ≈ = precio estimado con ese recargo (sin ventas de ese producto).</small>` : '');
    const des = F.filter(f => f.desfase).length;
    $('#es-aviso').hidden = !des;
    $('#es-aviso').innerHTML = des ? `⚠️ ${des} producto${des > 1 ? 's tienen' : ' tiene'} un coste distinto al de su receta actual (la receta ha cambiado en app.oralepadre). <button class="b b-mini" type="button" id="es-actualizar">Actualizar con la receta</button>` : '';
    document.querySelectorAll('[data-estab]').forEach(b => b.classList.toggle('activa', b.dataset.estab === vista));
    $('#es-carta').hidden = vista !== 'carta'; $('#es-recetas').hidden = vista !== 'recetas'; $('#es-resumen').hidden = vista !== 'resumen';
    if (vista === 'carta') pintaCarta(F); else if (vista === 'recetas') pintaRecetas(); else pintaResumen(F);
  }

  /* ── Resumen visual: cobertura, semáforo de food cost, familias, qué revisar y qué deja más ── */
  function pintaResumen(F) {
    const n = t => F.filter(f => f.fuente === t).length, tot = F.length || 1;
    const pr = n('receta') * 100 / tot, pm = n('mano') * 100 / tot;
    const real = F.filter(f => f.fuente !== 'estimado' && f.p.precio);
    const tramos = [['< 25 %', f => f.fc < 25, 'var(--nopal)'], ['25–30 %', f => f.fc >= 25 && f.fc < 30, '#7DB46C'], ['30–35 %', f => f.fc >= 30 && f.fc < 35, 'var(--oro)'], ['> 35 %', f => f.fc >= 35, 'var(--mal)']];
    const maxT = Math.max(1, ...tramos.map(([, t]) => real.filter(t).length));
    const cats = {}; real.forEach(f => { const c = f.cat ? f.cat.nombre : 'Otros'; if (/promo|3x2/i.test(c)) return; const o = cats[c] = cats[c] || { n: 0, coste: 0, base: 0 }; o.n++; o.coste += f.coste; o.base += f.precio / 1.1; });
    const fam = Object.entries(cats).map(([c, o]) => [c, o.coste * 100 / o.base, o.n]).sort((a, b) => b[1] - a[1]);
    const obj = f => Math.ceil(f.coste / 0.30 * 1.1 / 10) * 10;
    const caros = real.filter(f => f.fc > 32).sort((a, b) => b.fc - a.fc).slice(0, 6);
    const dejan = real.slice().sort((a, b) => b.margen - a.margen).slice(0, 6);
    const sin = F.filter(f => f.fuente === 'estimado');
    const item = (f, der) => `<button type="button" class="es-item" data-esir="${esc(f.p.id)}"><span><b>${esc(f.p.nombre)}</b><small>${esc(f.cat ? f.cat.nombre : '')} · ${f.precioReal ? '' : '≈ '}${euros(f.precio || 0)}</small></span>${der}</button>`;
    const col = fc => fc > 35 ? 'var(--mal)' : fc > 30 ? 'var(--oro)' : 'var(--nopal)';
    $('#es-resumen').innerHTML = `<div class="es-dash">
      <div class="panel es-cob"><h2>¿Cuánto está escandallado?</h2>
        <div class="es-donut" style="--a:${pr}%;--b:${pr + pm}%"><div><b>${Math.round(pr + pm)} %</b><small>con coste real</small></div></div>
        <ul class="es-ley"><li><i style="background:var(--nopal)"></i>Con receta <b>${n('receta')}</b></li><li><i style="background:var(--azul)"></i>Puesto a mano <b>${n('mano')}</b></li><li><i style="background:#E4DCD6"></i>Sin coste <b>${n('estimado')}</b></li></ul></div>
      <div class="panel"><h2>Semáforo de food cost</h2><p class="nota">Cuántos productos caen en cada franja (objetivo 28–32 %)</p>
        <div class="es-semaforo">${tramos.map(([t, fn, c]) => { const k = real.filter(fn).length; return `<div><span style="height:${Math.max(4, k * 100 / maxT)}%;background:${c}"><b>${k}</b></span><small>${t}</small></div>`; }).join('')}</div></div>
      <div class="panel"><h2>Food cost por familia</h2><div class="es-fams">${fam.map(([c, fc, k]) => `<div><span>${esc(c)} <small>${k}</small></span><i><u style="width:${Math.min(100, fc * 2)}%;background:${col(fc)}"></u><em style="left:60%"></em></i><b style="color:${col(fc)}">${num(fc, 1)} %</b></div>`).join('') || '<p class="nota">Aún no hay costes.</p>'}</div>
        <p class="nota">La rayita marca el 30 %.</p></div>
    </div>
    <div class="es-dash es-dash-3">
      <div class="panel"><h2>🔺 Revisar precio o ración</h2><p class="nota">Food cost por encima del 32 %. A la derecha, el precio que lo dejaría en el 30 %.</p>
        <div class="es-items">${caros.map(f => item(f, `<em class="es-fc" style="background:${col(f.fc)}">${num(f.fc, 1)} %</em><strong>→ ${euros(obj(f))}</strong>`)).join('') || '<p class="nota">🎉 Ningún producto pasa del 32 %.</p>'}</div></div>
      <div class="panel"><h2>💰 Los que más dejan</h2><p class="nota">Margen por unidad sin IVA: los que conviene empujar.</p>
        <div class="es-items">${dejan.map(f => item(f, `<em class="es-fc" style="background:${col(f.fc)}">${num(f.fc, 1)} %</em><strong>${euros(f.margen)}</strong>`)).join('')}</div></div>
      <div class="panel"><h2>📝 Falta su coste</h2><p class="nota">${sin.length} producto${sin.length === 1 ? '' : 's'} se estiman al ${PCT} %. Toca uno para ponerle receta o coste.</p>
        <div class="es-chips">${sin.slice(0, 18).map(f => `<button type="button" class="es-chip" data-esir="${esc(f.p.id)}">${esc(f.p.nombre)}</button>`).join('')}${sin.length > 18 ? `<button type="button" class="es-chip es-chip-mas">+${sin.length - 18} más</button>` : ''}${!sin.length ? '<p class="nota">🎉 Todo tiene coste.</p>' : ''}</div></div>
    </div>`;
  }

  const ETQ = { receta: '<span class="tag verde">Receta</span>', mano: '<span class="tag">A mano</span>', estimado: '<span class="tag rojo">Estimado</span>' };
  function pintaCarta(F) {
    const q = $('#es-buscar').value.trim().toLowerCase(); const fil = $('#es-filtro').value;
    const L = F.filter(f => (!q || f.p.nombre.toLowerCase().includes(q)) && (!fil || f.fuente === fil));
    $('#es-tabla').innerHTML = `<thead><tr><th>Producto</th><th class="num">Precio${CANAL === 'local' ? '' : ' ' + NOMC[CANAL]}</th><th class="num">Coste</th><th class="num">Food cost</th><th class="num">${CANAL === 'local' ? 'Margen' : 'Margen tras comisión'}</th><th>Origen</th></tr></thead><tbody>` +
      (L.map(f => `<tr data-ep="${esc(f.p.id)}" class="${f.fuente === 'estimado' ? 'es-sin' : ''}${abierto === f.p.id ? ' es-abierta' : ''}">
          <td><b>${esc(f.p.nombre)}</b><small>${esc(f.cat ? f.cat.nombre : '')}${f.r ? ` · receta «${esc(f.r.nombre)}»` : ''}</small></td>
          <td class="num">${f.precioReal ? '' : '≈ '}${euros(f.precio || 0)}${CANAL !== 'local' ? `<small>sala ${euros(f.p.precio || 0)}</small>` : ''}</td>
          <td class="num">${f.fuente === 'estimado' ? '≈ ' : ''}${euros(f.coste)}</td>
          <td class="num"><small class="${f.fc > 33 ? 'fc-mal' : 'fc-bien'}" style="display:inline">${num(f.fc, 1)} %</small></td>
          <td class="num">${f.fuente === 'estimado' ? '≈ ' : ''}${euros(f.margen)}</td>
          <td>${ETQ[f.fuente]}${f.desfase ? '<span class="tag rojo" title="La receta ha cambiado">Receta cambiada</span>' : ''}</td></tr>` +
        (abierto === f.p.id ? `<tr class="es-det"><td colspan="6">${detalle(f)}</td></tr>` : '')).join('') ||
        '<tr><td colspan="6" class="nota">Ningún producto coincide.</td></tr>') + '</tbody>';
  }

  function desglose(r) {
    if (!r) return '';
    const L = r.lineas || [];
    return `<table class="tabla es-lineas"><thead><tr><th>Ingrediente</th><th class="num">Cantidad</th><th class="num">Precio/ud</th><th class="num">Coste</th></tr></thead><tbody>
      ${L.map(l => `<tr><td>${esc(l.nombre)}${l.tipo === 'subreceta' ? ' <span class="tag">Subreceta</span>' : ''}</td><td class="num">${num(l.cantidad)} ${esc(l.unidad || '')}</td>
        <td class="num">${l.coste_unidad != null ? num(l.coste_unidad, 4).replace(/,?0+$/, '') + ' €' : '—'}</td><td class="num"><b>${euros(l.coste || 0)}</b></td></tr>`).join('') || '<tr><td colspan="4" class="nota">Esta receta no tiene ingredientes.</td></tr>'}
      </tbody><tfoot><tr><td colspan="3">Coste por ración${Number(r.rinde) > 1 ? ` (la receta rinde ${num(r.rinde)} ${esc(r.rinde_unidad || '')})` : ''}</td><td class="num"><b>${euros(r.coste || 0)}</b></td></tr></tfoot></table>
      ${r.notas ? `<p class="nota">${esc(r.notas)}</p>` : ''}`;
  }

  function detalle(f) {
    const opciones = recetas.map(r => `<option value="${esc(r.nombre)}" ${f.r && f.r.nombre === r.nombre ? 'selected' : ''}>${esc(r.nombre)} · ${euros(r.coste || 0)}</option>`).join('');
    return `<div class="es-ficha">
      ${f.r ? `<h3>Receta «${esc(f.r.nombre)}»</h3>${desglose(f.r)}` : `<p class="nota">Este producto no tiene receta en app.oralepadre con el mismo nombre. Si existe con otro nombre, elígela abajo; si no (bebidas, postres comprados…), pon el coste a mano.</p>`}
      <div class="es-acciones">
        <label>Receta <select id="es-sel-receta"><option value="">— Sin receta —</option>${opciones}</select></label>
        <button class="b b-ok b-mini" type="button" id="es-usar-receta">Usar coste de la receta</button>
        <span class="es-o">o</span>
        <label>Coste a mano (€) <input id="es-mano" inputmode="decimal" placeholder="0,00" value="${f.fuente === 'mano' ? aEur(f.coste) : ''}" style="width:90px"></label>
        <button class="b b-mini" type="button" id="es-guardar-mano">Guardar</button>
        ${f.fuente !== 'estimado' ? '<button class="b b-mini" type="button" id="es-quitar">Quitar coste</button>' : ''}
      </div></div>`;
  }

  async function guarda(lista) {
    try { await api.guardarCostes(LOCAL, lista); lista.forEach(c => { if (c.coste == null) delete costes[c.producto]; else costes[c.producto] = c; }); pinta(); }
    catch (ex) { alert(mensajeError(ex)); }
  }

  function pintaRecetas() {
    const q = $('#es-buscar-r').value.trim().toLowerCase();
    const usadas = new Map(); const mapa = porNombre();
    carta.productos.forEach(p => { const r = recetaDe(p, mapa); if (r) usadas.set(r.nombre, (usadas.get(r.nombre) || []).concat(p.nombre)); });
    $('#es-lista-r').innerHTML = recetas.filter(r => !q || r.nombre.toLowerCase().includes(q)).map(r => {
      const pr = r.precios || {}; const canales = Object.entries(pr).filter(([, v]) => Number(v) > 0);
      const enCarta = usadas.get(r.nombre);
      return `<details class="es-receta"><summary><b>${esc(r.nombre)}</b><span class="es-r-coste">${euros(r.coste || 0)}</span>
          <small>${esc(r.categoria || '')}${canales.length ? ' · ' + canales.map(([c, v]) => `${esc(c)} ${num(v, 2)} €`).join(' · ') : ''}</small>
          ${enCarta ? `<span class="tag verde">En carta: ${esc(enCarta.join(', '))}</span>` : '<span class="tag gris">No enlazada a la carta de este local</span>'}</summary>
        ${desglose(r)}</details>`;
    }).join('') || '<p class="nota">No hay recetas que coincidan.</p>';
  }

  /* ── Eventos ── */
  document.querySelectorAll('[data-estab]').forEach(b => b.onclick = () => { vista = b.dataset.estab; pinta(); });
  $('#es-buscar').oninput = pinta; $('#es-filtro').onchange = pinta; $('#es-buscar-r').oninput = pintaRecetas;
  $('#es-recargar').onclick = () => cargar();
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-sec="escandallos"]')) return;
    const cn = e.target.closest('[data-escanal]'); if (cn) { CANAL = cn.dataset.escanal; pinta(); return; }
    const ir = e.target.closest('[data-esir]'); if (ir) { vista = 'carta'; abierto = ir.dataset.esir; $('#es-filtro').value = ''; $('#es-buscar').value = ''; pinta(); const tr = document.querySelector(`tr[data-ep="${CSS.escape(abierto)}"]`); if (tr) tr.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const tb = e.target.closest('.es-chip-mas'); if (tb) { vista = 'carta'; $('#es-filtro').value = 'estimado'; pinta(); return; }
    if (e.target.id === 'es-actualizar') {
      const L = filas().filter(f => f.desfase).map(f => ({ producto: f.p.id, coste: f.r.coste, fuente: 'escandallo: ' + f.r.nombre }));
      if (confirm(`Se actualizarán ${L.length} costes con la receta actual. ¿Seguir?`)) guarda(L);
      return;
    }
    const tr = e.target.closest('tr[data-ep]');
    if (tr) { abierto = abierto === tr.dataset.ep ? null : tr.dataset.ep; pinta(); return; }
    if (!abierto) return;
    if (e.target.id === 'es-usar-receta') {
      const r = recetas.find(x => x.nombre === $('#es-sel-receta').value);
      if (!r) { alert('Elige una receta.'); return; }
      if (!(r.coste > 0)) { alert('Esa receta no tiene coste (faltan precios de ingredientes en app.oralepadre).'); return; }
      guarda([{ producto: abierto, coste: r.coste, fuente: 'escandallo: ' + r.nombre }]);
    } else if (e.target.id === 'es-guardar-mano') {
      const c = aCent($('#es-mano').value); if (c == null || c < 0) { alert('Pon el coste en euros, p. ej. 0,85'); return; }
      guarda([{ producto: abierto, coste: c, fuente: 'manual' }]);
    } else if (e.target.id === 'es-quitar') {
      if (confirm('¿Quitar el coste? Pasará a estimarse con el %.')) guarda([{ producto: abierto, coste: null }]);
    }
  });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.escandallos = { async init(local) { LOCAL = local; await cargar(); }, mostrar: () => cargar() };
})();
