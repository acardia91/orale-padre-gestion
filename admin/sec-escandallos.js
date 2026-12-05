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

  let LOCAL, recetas = [], carta = { productos: [], categorias: [] }, costes = {}, PCT = 30, abierto = null, vista = 'carta';

  async function cargar() {
    $('#es-error').hidden = true;
    let aj = {};
    [recetas, carta, costes, aj] = await Promise.all([
      api.escandallosDetalle().catch(e => { $('#es-error').textContent = 'No se han podido leer los escandallos: ' + mensajeError(e); $('#es-error').hidden = false; return []; }),
      api.carta(LOCAL), api.costes(LOCAL).catch(() => ({})), api.ajustesDelivery().catch(() => ({}))]);
    carta.productos = carta.productos || []; carta.categorias = carta.categorias || [];
    PCT = Number(aj.coste_pct_sin_detalle) > 0 ? Number(aj.coste_pct_sin_detalle) : 30;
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
        const base = (p.precio || 0) / 1.1;
        const desfase = c && r && r.coste > 0 && fuente === 'receta' && Math.abs(r.coste - c.coste) >= 5;
        return { p, r, coste, fuente, fc: base ? coste * 100 / base : 0, margen: Math.round(base - coste), desfase, cat: catDe(p.id) };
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
      k('Food cost medio', conCoste.length ? `${num(fcMedio, 1)} %` : '—', 'de los que tienen coste real (objetivo ≤ 30 %)');
    const des = F.filter(f => f.desfase).length;
    $('#es-aviso').hidden = !des;
    $('#es-aviso').innerHTML = des ? `⚠️ ${des} producto${des > 1 ? 's tienen' : ' tiene'} un coste distinto al de su receta actual (la receta ha cambiado en app.oralepadre). <button class="b b-mini" type="button" id="es-actualizar">Actualizar con la receta</button>` : '';
    document.querySelectorAll('[data-estab]').forEach(b => b.classList.toggle('activa', b.dataset.estab === vista));
    $('#es-carta').hidden = vista !== 'carta'; $('#es-recetas').hidden = vista !== 'recetas';
    if (vista === 'carta') pintaCarta(F); else pintaRecetas();
  }

  const ETQ = { receta: '<span class="tag verde">Receta</span>', mano: '<span class="tag">A mano</span>', estimado: '<span class="tag rojo">Estimado</span>' };
  function pintaCarta(F) {
    const q = $('#es-buscar').value.trim().toLowerCase(); const fil = $('#es-filtro').value;
    const L = F.filter(f => (!q || f.p.nombre.toLowerCase().includes(q)) && (!fil || f.fuente === fil));
    $('#es-tabla').innerHTML = `<thead><tr><th>Producto</th><th class="num">Precio</th><th class="num">Coste</th><th class="num">Food cost</th><th class="num">Margen</th><th>Origen</th></tr></thead><tbody>` +
      (L.map(f => `<tr data-ep="${esc(f.p.id)}" class="${f.fuente === 'estimado' ? 'es-sin' : ''}${abierto === f.p.id ? ' es-abierta' : ''}">
          <td><b>${esc(f.p.nombre)}</b><small>${esc(f.cat ? f.cat.nombre : '')}${f.r ? ` · receta «${esc(f.r.nombre)}»` : ''}</small></td>
          <td class="num">${euros(f.p.precio || 0)}</td>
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
