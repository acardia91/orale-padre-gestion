/* ÓRALE PADRE · admin · Proveedores
   Quién nos vende qué, a cuánto y en qué local; comparador con las alternativas encontradas; gestiones
   pendientes con cada proveedor y consejos para negociar. Los datos de partida salen de la hoja de costes
   (14/12/2026). Lo que se edita (contacto, días de pedido, notas, nuevos proveedores, gestiones hechas) se
   guarda en admin_docs como tipo 'nota' con datos.clase = 'proveedor' / 'prov-pendientes'. */
(function () {
  'use strict';
  const { api, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const e3 = n => n == null || n === '' ? '—' : (+n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + ' €';

  // ── Datos de partida (hoja de costes 14/12/2026). Precios sin IVA por unidad salvo que diga otra cosa.
  const BASE = [
    { clave: 'keico', nombre: 'Keico', cat: 'Bebidas', locales: 'Remedios, San Luis y Tomares (a confirmar)', fecha: '26/11/2026',
      notas: 'En noviembre subió: Coca-Cola +8,4 % (pack 8 de 4,79 a 5,19) y Aquarius +7,9 %. Agua y Cruzcampo lata están bien de precio.',
      productos: [['Coca-Cola / Zero lata 33 cl', 0.649], ['Fanta naranja / limón lata', 0.579], ['Aquarius limón / naranja lata', 0.768], ['Nestea lata', 0.680], ['Agua Vidaqua 50 cl', 0.241], ['Cruzcampo botellín 25 cl', 0.393], ['Cruzcampo lata 33 cl', 0.415]] },
    { clave: 'ccep', nombre: 'CCEP (Coca-Cola Europacific)', cat: 'Bebidas', locales: 'Sevilla Este', fecha: '16/10/2026',
      notas: 'Más barato que Keico en todos los refrescos (−10 % Coca-Cola, −22 % Fanta, −14 % Aquarius). Precio neto con punto verde.',
      productos: [['Coca-Cola / Zero lata 33 cl', 0.585], ['Fanta naranja / limón lata', 0.453], ['Aquarius lata', 0.659], ['Fuze Tea limón lata', 0.580], ['Agua Aquabona 50 cl', 0.329]] },
    { clave: 'hispalense', nombre: 'Hispalense de Bebidas', cat: 'Cerveza', locales: 'Sevilla Este y Tomares', fecha: '03/12/2026',
      notas: 'Desperados sale más caro que la venta al público en Amazon: pedir revisión. Fianza del barril aparte.',
      productos: [['Cruzcampo Especial tercio 33 cl', 0.913], ['Desperados 33 cl', 1.538], ['Cruzcampo Radler 33 cl', 0.988], ['Amstel Oro 0,0 33 cl', 1.143], ['Cruzcampo sin gluten 33 cl', 1.390], ['El Águila sin filtrar 33 cl', 1.698], ['Cerveza de barril (litro)', 3.829]] },
    { clave: 'morillo', nombre: 'Sucesores de Alejandro Morillo', cat: 'Cerveza (Heineken)', locales: 'Tomares', fecha: '11/12/2026',
      notas: 'Precios con 40–50 % de descuento. El barril Heineken: tarifa 4,60 €/L, pero una factura vino gratis y otra a 1,84 €/L y abonada: confirmar el precio real. Copas Heineken llegaron gratis como material.',
      productos: [['Heineken 0,0 tercio (retornable)', 0.879], ['Sol tercio', 1.311], ['Dos Equis 35,5 cl', 1.281], ['Cruzcampo sin gluten 33 cl', 0.923], ['Heineken de barril (litro)', 4.603]] },
    { clave: 'ana-albi', nombre: 'Ana Albi', cat: 'Postres', locales: 'Todos', fecha: '30/11/2026',
      notas: 'Kinder, Lotus y Cheesecake de pistacho. Oreo, Filipino y Ferrero no salen en sus facturas.',
      productos: [['Kinder', 2.10], ['Lotus', 2.10], ['Cheesecake pistacho', 2.10]] },
    { clave: 'neron', nombre: 'Nerón', cat: 'Envases', locales: 'Todos', fecha: '31/10/2026',
      notas: 'Precio acordado hasta el 31/12/2027. Más barato que García de Pou y Monouso: no cambiar.',
      productos: [['Tarrina salsa 60 cc', 0.035], ['Envase aluminio 590 + tapa', 0.145], ['Servilleta 20x20', 0.011]] },
    { clave: 'murex', nombre: 'Murex', cat: 'Envases', locales: 'Todos', fecha: '30/09/2026', notas: 'Bolsa kraft impresa. En precio de mercado.', productos: [['Bolsa kraft impresa', 0.135]] },
    { clave: 'r2r', nombre: 'R2R', cat: 'Alimentación', locales: 'Todos', fecha: '30/10/2026',
      notas: 'Tortilla de taco 12 cm (AZ057, caja 21,33 €): falta saber cuántas trae la caja. Cheddar CF001 15,28 € (≈5,09 €/kg). Cerdo asado del Don Vice: falta precio.',
      productos: [['Tortilla taco 12 cm (caja)', 21.33], ['Cheddar CF001 (caja ≈3 kg)', 15.28]] },
    { clave: 'tocaway', nombre: 'Tocaway', cat: 'Carnes cocinadas', locales: 'Todos', fecha: '2026', notas: 'Cochinita y pollo al pastor.', productos: [['Cochinita / pollo (kg)', 8.66]] },
    { clave: 'ivega', nombre: 'Ivega', cat: 'Carnes', locales: 'Todos', fecha: '2026', notas: 'Carrillada en crudo; cocinada sale a ≈12,85 €/kg por el rendimiento.', productos: [['Carrillada cruda (kg)', 8.50]] },
    { clave: 'atlanta', nombre: 'Atlanta', cat: 'Carnes y vegano', locales: 'Todos', fecha: '31/10/2026', notas: 'Heura del Doña Juana y pollo del Nude Don Brasa.', productos: [['Heura (kg)', 16.68], ['Pollo (kg)', 14.77]] },
  ];
  // Comparador: producto → opciones [proveedor, €/ud, nota, actual?]
  const COMP = [
    ['Coca-Cola lata 33 cl', [['Keico', 0.649, 'Remedios, San Luis, Tomares', 1], ['CCEP directo', 0.585, 'Lo que paga Sevilla Este', 1], ['Makro', 0.681, '16,35 € la caja de 24'], ['Makro · Pepsi Max', 0.490, 'Cambio de marca']]],
    ['Fanta lata 33 cl', [['Keico', 0.579, '', 1], ['CCEP directo', 0.453, 'Sevilla Este', 1], ['Makro', 0.583, '13,99 € / 24']]],
    ['Aquarius lata 33 cl', [['Keico', 0.768, '', 1], ['CCEP directo', 0.659, 'Sevilla Este', 1], ['Supermercado', 0.82, '0,99 € con IVA']]],
    ['Nestea / Fuze Tea lata', [['Keico (Nestea)', 0.680, '', 1], ['CCEP (Fuze Tea)', 0.580, 'Sevilla Este', 1], ['Makro (Fuze Tea)', 0.450, 'Oferta; precio normal 0,495']]],
    ['Cruzcampo lata 33 cl', [['Keico', 0.415, '', 1], ['Alcampo', 0.462, 'Más caro: no cambiar']]],
    ['Cruzcampo Especial tercio', [['Hispalense', 0.913, '', 1], ['Bodecall (online)', 0.959, 'Más caro: no cambiar']]],
    ['Desperados 33 cl', [['Hispalense', 1.538, '', 1], ['Amazon caja 24', 1.240, 'En oferta llega a 0,83']]],
    ['Cruzcampo sin gluten 33 cl', [['Hispalense', 1.390, 'Sevilla Este', 1], ['Morillo', 0.923, 'Tomares', 1]]],
    ['Tortilla taco 12 cm (maíz)', [['Escandallo 2025', 0.20, 'Referencia', 1], ['Mexsabores', 0.176, 'Caja HORECA 720 uds, 131,47 € con IVA']]],
    ['Tarrina salsa 60 cc', [['Nerón', 0.035, '', 1], ['García de Pou', 0.052, 'Con tapa']]],
    ['Envase aluminio 590', [['Nerón', 0.145, 'Con tapa', 1], ['Monouso', 0.151, 'Sin tapa']]],
    ['Jarritos', [['Zora Store', 2.471, 'Unidad, precio público'], ['Crevel Europe', null, 'Distribuidor B2B (Alemania), caja 24: pedir precio']]],
  ];
  const PEND = [
    ['ccep', 'Pedir a CCEP el precio de Sevilla Este para los locales que compran a Keico (−10 % Coca-Cola, −22 % Fanta, −14 % Aquarius).', 'Alto'],
    ['desperados', 'Pedir a Hispalense que revise el Desperados: 1,54 € frente a 1,24 € en Amazon al público.', 'Medio'],
    ['barril', 'Confirmar con Morillo el precio real del barril Heineken (tarifa 4,60 €/L, facturado 1,84 y abonado).', 'Alto'],
    ['singluten', 'Sevilla Este paga el Cruzcampo sin gluten a 1,39 € (Hispalense) y Tomares a 0,92 € (Morillo): pedirlo igual.', 'Medio'],
    ['fuze', 'Confirmar si el Fuze Tea sirve como el Nestea de la carta (Makro 0,45 €).', 'Bajo'],
    ['tortillas', 'Preguntar a R2R cuántas tortillas trae la caja AZ057 y pedir muestra/precio a Mexsabores.', 'Medio'],
    ['jarritos', 'Buscar proveedor de Jarritos: pedir precio de caja 24 a Crevel Europe.', 'Bajo'],
    ['postres', 'Localizar el proveedor y la factura de Oreo, Filipino y Ferrero.', 'Bajo'],
    ['heineken00', 'Confirmar con Morillo que la caja de Heineken 0,0 trae 24 (y el casco de 3,70 €).', 'Bajo'],
    ['donvice', 'Pedir a R2R el precio del cerdo asado del Don Vice.', 'Bajo'],
  ];

  let LOCAL, LOCALES = [], tab = 'lista', DOCS = [], abierta = null;
  const ids = () => LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
  const casa = () => LOCAL !== '*' ? LOCAL : ((LOCALES.find(l => l.id === 'tomares') || LOCALES[0] || {}).id);

  async function leer() { DOCS = []; await Promise.all(ids().map(async id => { const ds = await api.docs(id, 'nota').catch(() => []); DOCS.push(...ds.filter(d => d.datos && /^prov/.test(d.datos.clase || ''))); })); }
  function proveedores() {
    const m = new Map(BASE.map(p => [p.clave, { ...p, productos: p.productos.map(([n, pr]) => ({ n, pr })) }]));
    DOCS.filter(d => d.datos.clase === 'proveedor').sort((a, b) => String(a.actualizado).localeCompare(String(b.actualizado))).forEach(d => {
      const prev = m.get(d.datos.clave) || { productos: [] }; if (d.datos.borrado) { m.delete(d.datos.clave); return; }
      m.set(d.datos.clave, { ...prev, ...d.datos, productos: d.datos.productos || prev.productos, _doc: d }); });
    return [...m.values()].sort((a, b) => a.cat.localeCompare(b.cat) || a.nombre.localeCompare(b.nombre));
  }
  const docPend = () => DOCS.find(d => d.datos.clase === 'prov-pendientes');

  async function cargar() {
    $('#pv-error').hidden = true;
    document.querySelectorAll('[data-pvtab]').forEach(b => b.classList.toggle('activa', b.dataset.pvtab === tab));
    try { await leer(); pinta(); } catch (ex) { console.error(ex); $('#pv-error').textContent = mensajeError(ex); $('#pv-error').hidden = false; }
  }
  function pinta() {
    const P = proveedores(), dp = docPend(), hechos = (dp && dp.datos.hechos) || {}, extra = (dp && dp.datos.extra) || [];
    const pend = PEND.map(([id, t, pr]) => ({ id, t, pr })).concat(extra).filter(x => !hechos[x.id]);
    const ahorro = COMP.filter(([, o]) => o.some(x => x[3])).length;
    let h = `<div class="pks">
      <div class="pk pk-hero"><small>Proveedores</small><b>${P.length}</b><span>${[...new Set(P.map(p => p.cat))].length} tipos de producto</span></div>
      <div class="pk"><small>Gestiones pendientes</small><b>${pend.length}</b><span>${pend.filter(x => x.pr === 'Alto').length} de prioridad alta</span></div>
      <div class="pk"><small>Productos comparados</small><b>${COMP.length}</b><span>${ahorro} con proveedor actual conocido</span></div>
      <div class="pk"><small>Sin datos de contacto</small><b>${P.filter(p => !p.telefono && !p.email).length}</b><span>Rellénalos en cada ficha</span></div></div>`;
    if (tab === 'lista') h += lista(P);
    if (tab === 'comparar') h += comparar();
    if (tab === 'pendientes') h += pendientes(pend, hechos, extra);
    if (tab === 'consejos') h += consejos();
    $('#pv-cuerpo').innerHTML = h;
  }
  function lista(P) {
    return `<div class="panel"><div class="panel-cab"><h2>Quién nos vende qué</h2><button class="b b-mini" type="button" data-pvnuevo>+ Añadir proveedor</button></div>
      <div class="pv-grid">${P.map(p => `<article class="pv-card ${abierta === p.clave ? 'abierta' : ''}">
        <header><div><b>${esc(p.nombre)}</b><small>${esc(p.cat)} · ${esc(p.locales || '')}</small></div><span class="tag gris">${p.productos.length} productos</span></header>
        <div class="pv-datos">${p.comercial ? `<span>👤 ${esc(p.comercial)}</span>` : ''}${p.telefono ? `<a href="tel:${esc(p.telefono.replace(/\s/g, ''))}">📞 ${esc(p.telefono)}</a>` : ''}${p.email ? `<a href="mailto:${esc(p.email)}">✉️ ${esc(p.email)}</a>` : ''}
          ${p.dias ? `<span>🗓 Pedido: ${esc(p.dias)}</span>` : ''}${p.minimo ? `<span>Mínimo ${esc(p.minimo)}</span>` : ''}${p.pago ? `<span>💳 ${esc(p.pago)}</span>` : ''}
          ${!p.telefono && !p.email ? '<span class="txt-ojo">Sin contacto guardado</span>' : ''}</div>
        <p class="nota">${esc(p.notas || '')}</p>
        <button class="b b-mini" type="button" data-pvabre="${esc(p.clave)}">${abierta === p.clave ? 'Cerrar' : 'Ver precios y editar'}</button>
        ${abierta === p.clave ? ficha(p) : ''}</article>`).join('')}</div></div>`;
  }
  function ficha(p) {
    const c = (k, l, ph = '') => `<label>${l}<input data-pv="${k}" value="${esc(p[k] || '')}" placeholder="${ph}"></label>`;
    return `<div class="pv-ficha"><table class="tabla"><thead><tr><th>Producto</th><th class="num">€ sin IVA</th><th></th></tr></thead><tbody>
      ${p.productos.map((x, i) => `<tr><td><input data-pvpn="${i}" value="${esc(x.n)}"></td><td class="num"><input data-pvpp="${i}" type="number" step="0.001" value="${x.pr ?? ''}"></td><td><button class="b b-mini" type="button" data-pvquita="${i}" aria-label="Quitar">×</button></td></tr>`).join('')}</tbody></table>
      <button class="b b-mini" type="button" data-pvmas>+ Producto</button>
      <div class="rt-campos">${c('nombre', 'Nombre')}${c('cat', 'Qué nos vende')}${c('locales', 'Locales')}${c('comercial', 'Comercial', 'Nombre del comercial')}${c('telefono', 'Teléfono')}${c('email', 'Email')}
        ${c('dias', 'Días de pedido / reparto', 'p. ej. lunes y jueves')}${c('minimo', 'Pedido mínimo', 'p. ej. 150 €')}${c('pago', 'Forma de pago', 'p. ej. recibo a 30 días')}${c('fecha', 'Fecha de los precios')}</div>
      <label class="pv-notas">Notas<textarea data-pv="notas" rows="3">${esc(p.notas || '')}</textarea></label>
      <div class="ct-acc"><button class="b b-ok" type="button" data-pvguarda="${esc(p.clave)}">Guardar</button>${p._doc || !BASE.some(b => b.clave === p.clave) ? `<button class="b b-mini" type="button" data-pvborra="${esc(p.clave)}">Quitar proveedor</button>` : ''}</div></div>`;
  }
  function comparar() {
    return `<div class="panel"><div class="panel-cab"><h2>Comparar precios</h2><span class="nota">€ sin IVA por unidad · en verde el más barato · «actual» = lo que compramos hoy</span></div>
      <div class="pv-comp">${COMP.map(([prod, op]) => { const v = op.filter(o => o[1] != null); const min = Math.min(...v.map(o => o[1])); const act = v.filter(o => o[3]); const peor = act.length ? Math.max(...act.map(o => o[1])) : null;
        return `<div class="pv-fila"><b>${esc(prod)}</b><div>${op.slice().sort((a, b) => (a[1] ?? 99) - (b[1] ?? 99)).map(o => `<span class="pv-op ${o[1] === min ? 'mejor' : ''}">${esc(o[0])}${o[3] ? ' <i class="tag gris">actual</i>' : ''}<strong>${e3(o[1])}</strong>${peor && o[1] != null && o[1] < peor ? `<em class="txt-bien">−${Math.round((1 - o[1] / peor) * 100)} %</em>` : ''}${o[2] ? `<small>${esc(o[2])}</small>` : ''}</span>`).join('')}</div></div>`; }).join('')}</div>
      <p class="nota">El ahorro en euros según lo que vendéis está en <a href="#gasto">Gasto en producto → Dónde comprar más barato</a>.</p></div>`;
  }
  function pendientes(pend, hechos, extra) {
    const todos = PEND.map(([id, t, pr]) => ({ id, t, pr })).concat(extra);
    const hechas = todos.filter(x => hechos[x.id]);
    const fila = (x, h) => `<label class="pv-pend ${h ? 'hecha' : ''}"><input type="checkbox" data-pvhecho="${esc(x.id)}" ${h ? 'checked' : ''}><span>${esc(x.t)}</span>${x.pr ? `<i class="tag ${x.pr === 'Alto' ? 'rojo' : x.pr === 'Medio' ? 'oro' : 'gris'}">${x.pr}</i>` : ''}</label>`;
    return `<div class="panel"><h2>Gestiones con proveedores</h2><div class="pv-pends">${pend.map(x => fila(x, false)).join('') || '<p class="nota">Nada pendiente. 🎉</p>'}</div>
      <div class="pv-nueva"><input id="pv-tarea" placeholder="Añadir gestión: p. ej. pedir presupuesto de servilletas a otro proveedor"><button class="b b-mini" type="button" data-pvtarea>Añadir</button></div>
      ${hechas.length ? `<details class="pv-hechas"><summary>Hechas (${hechas.length})</summary>${hechas.map(x => fila(x, true)).join('')}</details>` : ''}</div>`;
  }
  function consejos() {
    const C = [
      ['Pide el mismo precio en todos los locales', 'Si un local paga menos por lo mismo (Coca-Cola en CCEP, sin gluten en Morillo), enséñale la factura al proveedor caro. Es el ahorro más rápido.'],
      ['Compra como grupo de 4 locales', 'Negocia un único precio por volumen total, aunque cada local reciba su pedido. Bebida y envases son lo que más se presta.'],
      ['Revisa precios cada trimestre', 'Las subidas llegan en silencio (Keico +8,4 % en Coca-Cola en noviembre). Compara la última factura con la anterior y actualiza el escandallo.'],
      ['Ten siempre una segunda opción', 'Un presupuesto de Makro o de otro distribuidor es la mejor herramienta para negociar, aunque no cambies.'],
      ['Fija el precio por escrito', 'Como Nerón hasta 2027: pide precio cerrado 12 meses a cambio de exclusividad o volumen.'],
      ['Cuida mínimos, portes y rappels', 'Un pedido mínimo alto obliga a tener stock parado; un rappel anual (descuento por volumen) puede valer más que bajar 2 céntimos.'],
      ['Controla el material gratis', 'Copas, neveras, barriles y casco: apúntalo. Si el proveedor lo da, que conste en el acuerdo; si se cambia de marca, se devuelve.'],
      ['Revisa cada albarán', 'Cantidad, precio y fecha frente al pedido. Los abonos (como el barril de Morillo) hay que reclamarlos si no llegan.'],
    ];
    return `<div class="panel"><h2>Cómo trabajar con proveedores</h2><div class="rt-recos">${C.map(([t, x]) => `<div class="rt-reco idea"><b>${t}</b><p>${x}</p></div>`).join('')}</div></div>`;
  }

  async function guardaProv(clave) {
    const p = proveedores().find(x => x.clave === clave) || { clave, productos: [] };
    const d = { clase: 'proveedor', clave };
    document.querySelectorAll('[data-pv]').forEach(i => d[i.dataset.pv] = i.value.trim());
    d.productos = [...document.querySelectorAll('[data-pvpn]')].map(i => ({ n: i.value.trim(), pr: (v => v === '' ? null : +v)(document.querySelector(`[data-pvpp="${i.dataset.pvpn}"]`).value) })).filter(x => x.n);
    if (!d.nombre) d.nombre = p.nombre || 'Proveedor';
    await api.guardarDoc({ id: p._doc && p._doc.id, local: (p._doc && p._doc.local) || casa(), tipo: 'nota', titulo: 'Proveedor · ' + d.nombre, datos: d });
  }
  async function guardaPend(cambio) {
    const dp = docPend(); const datos = { clase: 'prov-pendientes', hechos: {}, extra: [], ...(dp ? dp.datos : {}) }; cambio(datos);
    await api.guardarDoc({ id: dp && dp.id, local: (dp && dp.local) || casa(), tipo: 'nota', titulo: 'Gestiones con proveedores', datos });
  }
  const accion = async f => { try { await f(); await cargar(); } catch (ex) { console.error(ex); $('#pv-error').textContent = mensajeError(ex); $('#pv-error').hidden = false; } };

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-pvtab],[data-pvabre],[data-pvnuevo],[data-pvguarda],[data-pvborra],[data-pvmas],[data-pvquita],[data-pvtarea]'); if (!t || !t.closest('[data-sec="proveedores"]')) return;
    const ds = t.dataset;
    if (ds.pvtab) { tab = ds.pvtab; pinta(); document.querySelectorAll('[data-pvtab]').forEach(b => b.classList.toggle('activa', b.dataset.pvtab === tab)); }
    else if (ds.pvabre) { abierta = abierta === ds.pvabre ? null : ds.pvabre; pinta(); }
    else if (ds.pvnuevo !== undefined) { const clave = 'p' + Date.now().toString(36); accion(() => api.guardarDoc({ local: casa(), tipo: 'nota', titulo: 'Proveedor nuevo', datos: { clase: 'proveedor', clave, nombre: 'Proveedor nuevo', cat: 'Otros', locales: '', productos: [] } })).then(() => { abierta = clave; pinta(); }); }
    else if (ds.pvguarda) accion(() => guardaProv(ds.pvguarda));
    else if (ds.pvborra) { if (confirm('¿Quitar este proveedor de la lista?')) { const p = proveedores().find(x => x.clave === ds.pvborra); abierta = null;
      accion(() => BASE.some(b => b.clave === p.clave) ? api.guardarDoc({ id: p._doc && p._doc.id, local: (p._doc && p._doc.local) || casa(), tipo: 'nota', titulo: 'Proveedor · ' + p.nombre, datos: { clase: 'proveedor', clave: p.clave, borrado: true } }) : api.borrarDoc(p._doc.id)); } }
    else if (ds.pvmas !== undefined) { const tb = t.parentElement.querySelector('tbody'); const i = tb.rows.length; tb.insertAdjacentHTML('beforeend', `<tr><td><input data-pvpn="${i}" placeholder="Producto"></td><td class="num"><input data-pvpp="${i}" type="number" step="0.001"></td><td></td></tr>`); }
    else if (ds.pvquita) t.closest('tr').remove();
    else if (ds.pvtarea !== undefined) { const v = $('#pv-tarea').value.trim(); if (v) accion(() => guardaPend(d => d.extra = [...(d.extra || []), { id: 'x' + Date.now().toString(36), t: v }])); }
  });
  document.addEventListener('change', e => { const c = e.target.closest && e.target.closest('[data-pvhecho]'); if (!c) return; const id = c.dataset.pvhecho, v = c.checked;
    accion(() => guardaPend(d => { d.hechos = { ...(d.hechos || {}) }; if (v) d.hechos[id] = new Date().toISOString().slice(0, 10); else delete d.hechos[id]; })); });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.proveedores = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
