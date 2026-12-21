/* ÓRALE PADRE · admin · Control de merma
   Cruza lo que se compra con lo que se vende para ver si se pierde producto (merma, raciones
   grandes, roturas, invitaciones sin apuntar o robo).
   · Lo vendido sale de las ventas del mes por producto: Last App / TPV (sala y web) y el detalle
     diario de Uber y Glovo. Si un mes de delivery no tiene detalle, se pegan a mano las unidades
     del informe de la plataforma (pestaña «Ventas de delivery»).
   · Cada producto vendido se convierte en lo que consume: con su receta de app.oralepadre
     (gramos o unidades de cada ingrediente) o, si no tiene receta (bebidas, postres…), 1 unidad
     del propio producto.
   · Lo comprado lo apunta el encargado (o se pega de la hoja de facturas): cantidad y unidad,
     y si se quiere el stock al empezar y al terminar el mes.
   Consumo real = stock inicial + compras − stock final. Diferencia = real − lo que debió gastarse.
   Se guarda en admin_docs (tipo «nota», clase «merma-compras» y «merma-ventas»). */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, '').replace(/^(burro|burrito)\s+/, '').replace(/\s+x\s*\d+$/, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/ cremos[oa]$/, '');   // el proveedor no distingue la versión «cremosa» del postre
  const num = (n, d = 1) => (Math.round((+n || 0) * 10 ** d) / 10 ** d).toLocaleString('es-ES', { maximumFractionDigits: d });
  const aNum = v => { const n = parseFloat(String(v ?? '').replace(/\./g, '').replace(',', '.')); return isNaN(n) ? null : n; };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const mesLargo = m => { const [y, n] = m.split('-').map(Number); return `${MESES[n - 1]} ${y}`; };
  const CANALES = { local: 'Sala y web', uber: 'Uber Eats', glovo: 'Glovo' };
  // Unidades: todo se pasa a kg, l o ud.
  const UNI = { g: ['kg', 0.001], gr: ['kg', 0.001], gramos: ['kg', 0.001], kg: ['kg', 1], kilo: ['kg', 1], kilos: ['kg', 1], ml: ['l', 0.001], cl: ['l', 0.01], l: ['l', 1], lt: ['l', 1], litro: ['l', 1], litros: ['l', 1], ud: ['ud', 1], uds: ['ud', 1], u: ['ud', 1], unidad: ['ud', 1], unidades: ['ud', 1] };
  const base = u => UNI[String(u || 'ud').toLowerCase().trim()] || ['ud', 1];

  let LOCAL, LOCALES = [], mes = null, tab = 'cruce', filtro = '', busca = '', RECETAS = null, DOCS = [], CATS = null;
  // Sin receta sólo se cruza por unidades lo que se vende tal cual: bebidas, postres envasados, agua…
  const POR_UNIDAD = /beb|refresc|cerve|agua|zumo|jarrit|postre|helado|vino|tinto/i;
  const mesAnterior = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('sv-SE').slice(0, 7); };
  const rango = m => { const [y, n] = m.split('-').map(Number); return [new Date(y, n - 1, 1), new Date(y, n, 1)]; };
  const f = d => d.toLocaleDateString('sv-SE');
  // «Todos los locales»: se suman compras y ventas de los 4 (útil mientras un proveedor sirve a varios locales con una sola factura).
  const TODOS = () => LOCAL === '*';
  const ids = () => TODOS() ? LOCALES.map(l => l.id) : [LOCAL];
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');
  const doc = clase => DOCS.find(d => d.datos && d.datos.clase === clase && d.datos.mes === mes);
  const docVentas = (canal, id = LOCAL) => DOCS.find(d => d.datos && d.datos.clase === 'merma-ventas' && d.datos.mes === mes && d.datos.canal === canal && (!TODOS() || d.local === id));

  async function cargar() {
    $('#mm-error').hidden = true;
    if (!mes) mes = mesAnterior(); $('#mm-mes').value = mes;
    document.querySelectorAll('[data-mmtab]').forEach(b => b.classList.toggle('activa', b.dataset.mmtab === tab));
    $('#mm-cuerpo').classList.add('cargando');
    try {
      DOCS = (await Promise.all(ids().map(id => api.docs(id, 'nota').then(ds => ds.map(d => ({ ...d, local: d.local || id }))).catch(() => [])))).flat()
        .filter(d => d.datos && /^merma-/.test(d.datos.clase || ''));
      if (RECETAS === null) RECETAS = await api.escandallosDetalle().catch(() => []);
      if (CATS === null) { CATS = new Map(); const c = await api.carta(ids()[0]).catch(() => ({}));
        (c.categorias || []).forEach(k => (k.productos || []).forEach(id => { const p = (c.productos || []).find(x => x.id === id); if (p && !CATS.has(norm(p.nombre))) CATS.set(norm(p.nombre), k.nombre); })); }
      const V = await ventas();
      if (tab === 'cruce') pintaCruce(V); else if (tab === 'compras') pintaCompras(V); else if (tab === 'ventas') pintaVentas(V); else pintaComo();
    } catch (ex) { console.error(ex); $('#mm-error').textContent = mensajeError(ex); $('#mm-error').hidden = false; }
    $('#mm-cuerpo').classList.remove('cargando');
  }

  /* ── Ventas del mes por producto y canal ── */
  async function ventas() {
    const [d, h] = rango(mes); const hoy = new Date(); hoy.setHours(0, 0, 0, 0); const fin = h > hoy ? hoy : h;
    const diasMes = Math.round((h - d) / 864e5), dias = Math.max(0, Math.round((fin - d) / 864e5));
    const P = {}; const pon = (canal, nombre, uds, cat) => { if (!(uds > 0) || !nombre || /^(a nombre|varios|descuento|propina|parte \d)/i.test(nombre)) return;
      const k = norm(nombre); const o = P[k] = P[k] || { nombre, local: 0, uber: 0, glovo: 0, cat: '' }; o[canal] += uds; if (cat && !o.cat) o.cat = cat; };
    // Sala y web: Last App (por periodos) o el TPV propio.
    const fuentes = new Set();
    for (const id of ids()) {
      const pr = await api.productosImportados(id, d.toISOString(), fin.toISOString()).catch(() => []);
      pr.forEach(r => { const a = new Date(r.desde + 'T00:00'), b = new Date(r.hasta + 'T00:00'); const tot = Math.max(1, (b - a) / 864e5);
        const fr = Math.max(0, (Math.min(b, fin) - Math.max(a, d)) / 864e5) / tot; if (fr > 0) pon('local', r.producto, r.unidades * fr, r.categoria); });
      const propios = (await api.ticketsEntre(id, d.toISOString(), fin.toISOString()).catch(() => [])).filter(t => !t.anulado);
      propios.forEach(t => (t.lineas || []).forEach(l => pon('local', l.nombre, +l.cantidad)));
      if (pr.length) fuentes.add('Last App'); if (propios.length || !pr.length) fuentes.add('TPV');
    }
    // Delivery: lo pegado a mano para ese mes manda; si no, el detalle diario que haya (local a local).
    const cob = { local: [...fuentes].join(' + '), uber: null, glovo: null };
    const dr = (await api.deliveryEntre(f(d), f(new Date(fin - 864e5))).catch(() => [])).filter(r => ids().includes(r.local));
    ['uber', 'glovo'].forEach(c => {
      const parte = ids().map(id => {
        const man = docVentas(c, id);
        if (man) { (man.datos.lineas || []).forEach(l => pon(c, l.producto, +l.uds)); return { tipo: 'mano' }; }
        const filas = dr.filter(r => r.plataforma === c && r.local === id); const con = filas.filter(r => r.detalle && (r.detalle.productos || []).length);
        con.forEach(r => r.detalle.productos.forEach(x => pon(c, x.nombre || x.producto, +(x.uds || x.unidades || 0))));
        return { tipo: con.length >= dias - 1 && dias ? 'ok' : con.length ? 'parcial' : 'nada', dias: con.length, de: dias, pedidos: filas.reduce((s, r) => s + (+r.pedidos || 0), 0) }; });
      const peor = ['nada', 'parcial', 'ok', 'mano'].find(t => parte.some(x => x.tipo === t));
      cob[c] = { tipo: peor === 'ok' && parte.some(x => x.tipo === 'mano') ? 'mano' : peor, dias: Math.min(...parte.map(x => x.tipo === 'mano' ? dias : x.dias)), de: dias,
        pedidos: parte.reduce((s, x) => s + (x.pedidos || 0), 0) };
    });
    return { P, cob, dias, diasMes };
  }

  /* ── Lo que debió gastarse: recetas o 1 ud del producto ── */
  function teorico(V) {
    const mapa = new Map((RECETAS || []).map(r => [norm(r.nombre), r]));
    const receta = n => { if (mapa.has(n)) return mapa.get(n); for (const [k, r] of mapa) if (k.length > 5 && (n.startsWith(k + ' ') || k.startsWith(n + ' '))) return r; return null; };
    const A = {}, SIN = [];   // artículo → { nombre, unidad, teo, de: [productos], tipo } · SIN: vendidos sin receta (no se pueden cruzar)
    const suma = (nombre, unidad, q, prod, tipo) => { const [u, k] = base(unidad); const key = norm(nombre) + '|' + u;
      const o = A[key] = A[key] || { key, nombre, unidad: u, teo: 0, de: new Set(), tipo }; o.teo += q * k; o.de.add(prod); };
    Object.values(V.P).forEach(p => { const uds = p.local + p.uber + p.glovo; const r = receta(norm(p.nombre));
      if (r && (r.lineas || []).length) { const rinde = +r.rinde || 1;
        r.lineas.filter(l => (l.tipo || 'ingrediente') === 'ingrediente' && +l.cantidad > 0).forEach(l => suma(l.nombre, l.unidad, uds * l.cantidad / rinde, p.nombre, 'receta')); }
      else { const cat = p.cat || (CATS && CATS.get(norm(p.nombre))) || '';
        if (POR_UNIDAD.test(cat) || POR_UNIDAD.test(p.nombre) || /coca|fanta|aquarius|nestea|cruzcampo|heineken|mahou|corona|sprite|fuze|aquabona/i.test(p.nombre)) suma(p.nombre, 'ud', uds, p.nombre, 'unidad');
        else SIN.push({ nombre: p.nombre, uds }); } });
    A.__sin = SIN; return A;
  }

  let SINREC = [];
  function lineasCompra() { return DOCS.filter(d => d.datos.clase === 'merma-compras' && d.datos.mes === mes).flatMap(d => d.datos.lineas || []); }
  function cruce(V) {
    const A = teorico(V); const C = lineasCompra(); const fila = {}; SINREC = A.__sin || []; delete A.__sin;
    Object.values(A).forEach(a => fila[a.key] = { ...a, compra: null });
    C.forEach(c => { const [u, k] = base(c.unidad); const key = norm(c.equivale || c.articulo) + '|' + u;
      const o = fila[key] = fila[key] || { key, nombre: c.equivale || c.articulo, unidad: u, teo: 0, de: new Set(), tipo: 'sin-ventas', compra: null };
      const q = (aNum(c.cantidad) || 0) * k; const prev = o.compra || { q: 0, ini: 0, fin: 0, eur: 0, hayStock: false };
      prev.q += q; prev.eur += aNum(c.eur) || 0;
      if (aNum(c.stock_ini) != null || aNum(c.stock_fin) != null) { prev.hayStock = true; prev.ini += (aNum(c.stock_ini) || 0) * k; prev.fin += (aNum(c.stock_fin) || 0) * k; }
      o.compra = prev; });
    return Object.values(fila).map(o => { if (!o.compra) return { ...o, estado: 'sin-compra' };
      const real = o.compra.ini + o.compra.q - o.compra.fin; const dif = real - o.teo; const pct = o.teo ? dif * 100 / o.teo : null;
      const pu = o.compra.q ? o.compra.eur / o.compra.q : 0;
      const estado = !o.teo ? 'sin-ventas' : pct < -5 ? 'faltan' : pct <= 3 ? 'bien' : pct <= 8 ? 'ojo' : 'mal';
      return { ...o, real, dif, pct, valor: dif * pu, pu, estado }; });
  }

  const ETQ = { bien: ['verde', 'Cuadra'], ojo: ['oro', 'Vigilar'], mal: ['rojo', 'Se pierde'], faltan: ['gris', 'Faltan compras o stock'], 'sin-compra': ['gris', 'Sin compras apuntadas'], 'sin-ventas': ['gris', 'Sin ventas que lo usen'] };
  const cant = (q, u) => `${num(q, u === 'ud' ? 0 : 2)} ${u}`;

  function avisoCobertura(V) {
    const t = ['uber', 'glovo'].map(c => { const x = V.cob[c]; if (!x || x.tipo === 'ok' || x.tipo === 'mano') return '';
      return `<li><b>${CANALES[c]}</b>: ${x.tipo === 'nada' ? 'sin detalle de productos este mes' : `detalle sólo de ${x.dias} de ${x.de} días`}${x.pedidos ? ` (${x.pedidos} pedidos)` : ''}. <a href="#" data-mmtab="ventas">Pega el informe de ${CANALES[c]}</a> para contarlo entero.</li>`; }).join('');
    return t ? `<div class="aviso aviso-suave"><b>Ojo: faltan ventas por contar</b>, así que «debió gastarse» sale más bajo de lo real y la merma parecerá mayor.<ul>${t}</ul></div>` : '';
  }

  function pintaCruce(V) {
    const F = cruce(V); const conC = F.filter(x => x.compra && x.teo);
    const perdido = conC.filter(x => x.dif > 0).reduce((s, x) => s + x.valor, 0);
    const malos = conC.filter(x => x.estado === 'mal').sort((a, b) => b.valor - a.valor);
    const k = (t, v, s, cls) => `<div class="kpi ${cls || ''}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const L = F.filter(x => !filtro || (filtro === 'bebidas' ? x.tipo === 'unidad' || (x.tipo === 'sin-ventas' && x.unidad === 'ud') : filtro === 'ingredientes' ? x.tipo === 'receta' : filtro === 'problemas' ? ['mal', 'ojo'].includes(x.estado) : true))
      .sort((a, b) => (!!b.compra - !!a.compra) || ((b.valor || 0) - (a.valor || 0)) || (b.teo - a.teo));
    let html = avisoCobertura(V) + `<div class="kpis">
      ${k('Artículos cruzados', conC.length, `${F.filter(x => !x.compra && x.teo).length} vendidos sin compras apuntadas`)}
      ${k('Valor perdido', perdido ? euros(Math.round(perdido * 100)) : '—', 'lo comprado de más sobre lo vendido (precio de compra)', perdido > 0 ? 'alerta' : '')}
      ${k('Peor artículo', malos[0] ? esc(malos[0].nombre) : '—', malos[0] ? `${num(malos[0].pct)} % de más · ${euros(Math.round(malos[0].valor * 100))}` : 'nada por encima del 8 %')}
      ${k('Ventas contadas', `${V.dias} de ${V.diasMes} días`, ['local', 'uber', 'glovo'].map(c => `${CANALES[c]}: ${c === 'local' ? V.cob.local : V.cob[c] && (V.cob[c].tipo === 'mano' ? 'a mano' : V.cob[c].tipo === 'ok' ? 'completo' : V.cob[c].tipo === 'parcial' ? 'parcial' : 'sin datos')}`).join(' · '))}</div>
      <div class="es-canal">${[['', 'Todo'], ['bebidas', 'Bebidas y productos por unidad'], ['ingredientes', 'Ingredientes (por receta)'], ['problemas', 'Sólo lo que no cuadra']].map(([v, t]) => `<button type="button" class="b b-mini ${filtro === v ? 'activa' : ''}" data-mmfil="${v}">${t}</button>`).join('')}
        <input type="search" class="mm-busca" id="mm-busca" placeholder="Buscar artículo o plato (coca, tortilla, burro…)" value="${esc(busca)}" aria-label="Buscar artículo"></div>
      <div class="panel"><div class="tabla-wrap"><table class="tabla mm-tabla"><thead><tr><th>Artículo</th><th class="num">Debió gastarse</th><th class="num">Comprado</th><th class="num">Stock ini → fin</th><th class="num">Gastado real</th><th class="num">Diferencia</th><th class="num">€</th><th></th></tr></thead><tbody>
      ${L.map(x => { const [c, t] = ETQ[x.estado];
        return `<tr data-mmq="${esc(norm([x.nombre, ...(x.de || [])].join(' ')))}"><td><b>${esc(x.nombre)}</b><small>${x.tipo === 'receta' ? 'Ingrediente · ' + esc([...x.de].slice(0, 3).join(', ')) + (x.de.size > 3 ? ` y ${x.de.size - 3} más` : '') : x.tipo === 'unidad' ? 'Se vende por unidad' : 'Comprado, sin ventas que lo usen'}</small></td>
          <td class="num">${x.teo ? cant(x.teo, x.unidad) : '—'}</td><td class="num">${x.compra ? cant(x.compra.q, x.unidad) : '—'}</td>
          <td class="num">${x.compra && x.compra.hayStock ? `${cant(x.compra.ini, x.unidad)} → ${cant(x.compra.fin, x.unidad)}` : '—'}</td>
          <td class="num">${x.compra ? cant(x.real, x.unidad) : '—'}</td>
          <td class="num">${x.compra && x.teo ? `<b class="${x.estado === 'mal' ? 'txt-mal' : x.estado === 'ojo' ? 'txt-ojo' : ''}">${x.dif >= 0 ? '+' : '−'}${cant(Math.abs(x.dif), x.unidad)}</b><small>${x.pct >= 0 ? '+' : '−'}${num(Math.abs(x.pct))} %</small>` : '—'}</td>
          <td class="num">${x.compra && x.teo && x.pu ? euros(Math.round(x.valor * 100)) : '—'}</td><td><span class="tag ${c}">${t}</span></td></tr>`; }).join('') || '<tr><td colspan="8" class="nota">No hay ventas ni compras este mes.</td></tr>'}
      </tbody></table><p class="nota" id="mm-busca-nada" hidden>Nada coincide con la búsqueda.</p></div>
      ${SINREC.length ? `<details class="mm-sinrec"><summary>${SINREC.length} productos vendidos sin receta no se pueden cruzar (sus ingredientes no cuentan)</summary><p class="nota">${SINREC.sort((a, b) => b.uds - a.uds).map(x => `${esc(x.nombre)} (${num(x.uds, 0)})`).join(' · ')}</p><p class="nota">Ponles receta en app.oralepadre (o, los combos, con las recetas de lo que llevan) para que entren en el cruce.</p></details>` : ''}
      <p class="nota">Diferencia = lo gastado de verdad (stock inicial + compras − stock final) menos lo que debió gastarse según lo vendido. Hasta +3 % es normal (mermas de cocina, roturas); de +3 a +8 %, vigilar; más de +8 %, se está perdiendo producto: raciones más grandes que la receta, invitaciones o consumo del equipo sin apuntar, roturas o robo. Si sale negativa, faltan compras o stock por apuntar (o la receta lleva más de lo que se pone).</p></div>`;
    $('#mm-cuerpo').innerHTML = html; aplicaBusca();
  }
  // Buscador: filtra las filas en el momento, sin volver a pintar (no se pierde el foco)
  function aplicaBusca() {
    const q = norm(busca).trim(); let n = 0;
    document.querySelectorAll('[data-sec="merma"] [data-mmq]').forEach(tr => { const ok = !q || q.split(/\s+/).every(w => tr.dataset.mmq.includes(w)); tr.hidden = !ok; if (ok) n++; });
    const v = document.querySelector('#mm-busca-nada'); if (v) v.hidden = !(q && !n);
  }
  document.addEventListener('input', e => { if (e.target.id !== 'mm-busca') return; busca = e.target.value; aplicaBusca(); });

  /* ── Compras del mes ── */
  function soloLectura(que) {
    const ds = DOCS.filter(d => d.datos.mes === mes && (que === 'compras' ? d.datos.clase === 'merma-compras' : d.datos.clase === 'merma-ventas'));
    $('#mm-cuerpo').innerHTML = `<div class="aviso aviso-suave">Estás viendo <b>todos los locales juntos</b>. Para apuntar o cambiar ${que === 'compras' ? 'compras' : 'ventas pegadas'}, elige un local arriba.</div>` +
      (ds.length ? ds.sort((a, b) => a.local.localeCompare(b.local)).map(d => `<div class="panel"><div class="panel-cab"><h2>${esc(nombreLocal(d.local))}${d.datos.canal ? ' · ' + CANALES[d.datos.canal] : ''}</h2><span class="nota">${(d.datos.lineas || []).length} líneas</span></div>
        <div class="tabla-wrap"><table class="tabla mm-tabla"><tbody>${(d.datos.lineas || []).map(l => que === 'compras'
          ? `<tr><td>${esc(l.articulo)}${l.equivale ? `<small>se vende como ${esc(l.equivale)}</small>` : ''}</td><td class="num">${esc(l.cantidad)} ${esc(l.unidad || 'ud')}</td><td class="num">${l.eur ? esc(l.eur) + ' €' : ''}</td></tr>`
          : `<tr><td>${esc(l.producto)}</td><td class="num">${num(l.uds, 0)}</td></tr>`).join('')}</tbody></table></div></div>`).join('')
        : `<p class="nota">No hay ${que === 'compras' ? 'compras apuntadas' : 'ventas pegadas a mano'} en ningún local para ${esc(mesLargo(mes))}.</p>`);
  }
  function pintaCompras(V) {
    if (TODOS()) return soloLectura('compras');
    const A = teorico(V); delete A.__sin; const sug = [...new Set(Object.values(A).map(a => a.nombre))].sort((a, b) => a.localeCompare(b));
    const L = lineasCompra(); const filas = L.length ? L : [{}, {}, {}];
    const fila = (c, i) => `<tr data-mmi="${i}">
      <td><input name="articulo" list="mm-sug" value="${esc(c.articulo || '')}" placeholder="Coca-Cola lata, Tortilla 30 cm, Pollo…"></td>
      <td><input name="cajas" inputmode="decimal" value="${esc(c.cajas ?? '')}" placeholder="cajas" style="width:64px"></td>
      <td><input name="por_caja" inputmode="decimal" value="${esc(c.por_caja ?? '')}" placeholder="por caja" style="width:70px"></td>
      <td><input name="cantidad" inputmode="decimal" value="${esc(c.cantidad ?? '')}" placeholder="total" style="width:76px"></td>
      <td><select name="unidad">${['ud', 'kg', 'g', 'l', 'ml'].map(u => `<option ${(c.unidad || 'ud') === u ? 'selected' : ''}>${u}</option>`).join('')}</select></td>
      <td><input name="eur" inputmode="decimal" value="${esc(c.eur ?? '')}" placeholder="€ sin IVA" style="width:80px"></td>
      <td><input name="stock_ini" inputmode="decimal" value="${esc(c.stock_ini ?? '')}" placeholder="—" style="width:64px"></td>
      <td><input name="stock_fin" inputmode="decimal" value="${esc(c.stock_fin ?? '')}" placeholder="—" style="width:64px"></td>
      <td><input name="equivale" list="mm-sug" value="${esc(c.equivale || '')}" placeholder="(si se llama distinto)"></td>
      <td><button type="button" class="b b-mini" data-mmquita="${i}" aria-label="Quitar">✕</button></td></tr>`;
    const d = doc('merma-compras');
    $('#mm-cuerpo').innerHTML = `<form class="panel" id="mm-form-compras"><div class="panel-cab"><h2>Compras de ${esc(mesLargo(mes))}</h2><span class="nota">${d ? 'Guardado el ' + new Date(d.actualizado).toLocaleString('es-ES') : 'Sin guardar'}</span></div>
      <p class="nota">Una fila por artículo, sumando todas las facturas del mes. Pon cajas × unidades por caja, o el total directamente. El stock es opcional pero hace el cruce exacto: lo que había el día 1 y lo que queda el último día. En «se llama» elige el nombre de la receta o del producto vendido si en la factura sale distinto (p. ej. factura «Coca Cola 33cl» → producto «Coca-Cola Normal»).</p>
      <datalist id="mm-sug">${sug.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <div class="tabla-wrap"><table class="tabla mm-compras"><thead><tr><th>Artículo</th><th>Cajas</th><th>Por caja</th><th>Cantidad</th><th>Unidad</th><th>Importe</th><th>Stock día 1</th><th>Stock final</th><th>Se llama</th><th></th></tr></thead>
      <tbody>${filas.map(fila).join('')}</tbody></table></div>
      <div class="mm-acc"><button type="button" class="b" id="mm-mas">+ Añadir fila</button><button type="submit" class="b b-ok">Guardar compras</button></div>
      <details class="mm-pegar"><summary>Pegar desde una hoja de cálculo</summary>
        <p class="nota">Copia las columnas <b>artículo · cantidad · unidad · importe</b> (y si quieres <b>stock inicial · stock final</b>) y pégalas aquí. Se añaden a la tabla.</p>
        <textarea id="mm-pega" rows="5" placeholder="Coca-Cola lata 33 cl	96	ud	38,40"></textarea><button type="button" class="b b-mini" id="mm-pega-ok">Añadir a la tabla</button></details></form>`;
  }
  function leeCompras() {
    return [...document.querySelectorAll('#mm-form-compras tbody tr')].map(tr => { const g = n => tr.querySelector(`[name="${n}"]`).value.trim();
      const cajas = aNum(g('cajas')), por = aNum(g('por_caja')); let cantidad = g('cantidad'); if (!cantidad && cajas && por) cantidad = String(cajas * por).replace('.', ',');
      return { articulo: g('articulo'), cajas: g('cajas'), por_caja: g('por_caja'), cantidad, unidad: g('unidad'), eur: g('eur'), stock_ini: g('stock_ini'), stock_fin: g('stock_fin'), equivale: g('equivale') }; })
      .filter(l => l.articulo && (aNum(l.cantidad) || aNum(l.stock_ini) || aNum(l.stock_fin)));
  }

  /* ── Ventas de delivery pegadas a mano (informe de Uber o Glovo) ── */
  function pintaVentas(V) {
    if (TODOS()) return soloLectura('ventas');
    $('#mm-cuerpo').innerHTML = ['uber', 'glovo'].map(c => { const d = docVentas(c); const x = V.cob[c] || {};
      const txt = d ? (d.datos.lineas || []).map(l => `${l.uds}\t${l.producto}`).join('\n') : '';
      return `<form class="panel" data-mmventas="${c}"><div class="panel-cab"><h2>${CANALES[c]} · ${esc(mesLargo(mes))}</h2><span class="nota">${d ? 'Pegado a mano: manda sobre el detalle diario' : x.tipo === 'ok' ? 'El detalle diario está completo: no hace falta' : x.tipo === 'parcial' ? `Detalle diario de ${x.dias} de ${x.de} días` : 'Sin detalle de productos'}</span></div>
        <p class="nota">Del informe de ventas por producto de ${CANALES[c]} del mes entero: una línea por producto con <b>unidades</b> y <b>nombre</b> (en cualquier orden, separados por tabulador, punto y coma o espacio).</p>
        <textarea name="pega" rows="7" placeholder="34	Coca-Cola Normal\n21	Agua\n12	Burro Don Juárez">${esc(txt)}</textarea>
        <div class="mm-acc"><button type="submit" class="b b-ok">Guardar ${CANALES[c]}</button>${d ? `<button type="button" class="b" data-mmborra="${esc(d.id)}">Quitar y usar el detalle diario</button>` : ''}</div></form>`; }).join('');
  }
  const parseVentas = t => String(t || '').split(/\n/).map(s => s.trim()).filter(Boolean).map(s => {
    const p = s.split(/\t|;/).map(x => x.trim()).filter(Boolean); let uds = null, prod = '';
    if (p.length >= 2) { const i = p.findIndex(x => aNum(x) != null && /^[\d.,]+$/.test(x)); if (i >= 0) { uds = aNum(p[i]); prod = p.filter((_, j) => j !== i)[0]; } }
    if (uds == null) { const m = s.match(/^([\d.,]+)\s*x?\s+(.+)$/i) || s.match(/^(.+?)\s+x?\s*([\d.,]+)$/i); if (m) { const a = aNum(m[1]); uds = a != null && /^[\d.,]+$/.test(m[1]) ? a : aNum(m[2]); prod = a != null && /^[\d.,]+$/.test(m[1]) ? m[2] : m[1]; } }
    return uds > 0 && prod ? { producto: prod, uds } : null; }).filter(Boolean);

  function pintaComo() {
    $('#mm-cuerpo').innerHTML = `<div class="panel"><h2>Cómo se usa</h2><ol class="mm-pasos">
      <li><b>Cada mes, apunta las compras</b> en «Compras del mes»: lo que dicen las facturas de proveedores (o pégalo de la hoja). Empieza por lo que más se puede perder: <b>bebidas, carnes, queso, aguacate y tortillas</b>.</li>
      <li><b>Si puedes, cuenta el stock</b> el último día del mes (y el primero). Sin stock, un mes que compras para dos sale como merma.</li>
      <li><b>Comprueba que las ventas están completas</b>: si Uber o Glovo salen «parcial», pega su informe de ventas por producto en «Ventas de delivery».</li>
      <li><b>Mira el cruce</b>. Lo que pase del 8 % hay que mirarlo: gramaje en cocina, invitaciones y comidas del equipo sin apuntar, roturas, caducados o robo.</li></ol>
      <p class="nota">Las bebidas y lo que se vende tal cual se cruzan por unidades. Lo que va en platos se cruza por kilos o unidades según la receta de app.oralepadre: si una receta está mal o le falta un ingrediente, el cruce también saldrá mal, así que revisa la receta antes de sospechar.</p></div>`;
  }

  /* ── Eventos ── */
  document.addEventListener('click', async e => {
    if (!e.target.closest || !e.target.closest('[data-sec="merma"]')) return;
    const t = e.target.closest('[data-mmtab]'); if (t) { e.preventDefault(); tab = t.dataset.mmtab; cargar(); return; }
    const fl = e.target.closest('[data-mmfil]'); if (fl) { filtro = fl.dataset.mmfil; cargar(); return; }
    const q = e.target.closest('[data-mmquita]'); if (q) { q.closest('tr').remove(); return; }
    if (e.target.id === 'mm-mas') { const tb = $('#mm-form-compras tbody'); const tr = tb.lastElementChild.cloneNode(true); tr.querySelectorAll('input').forEach(i => i.value = ''); tb.appendChild(tr); return; }
    if (e.target.id === 'mm-pega-ok') { const tb = $('#mm-form-compras tbody'); const plantilla = tb.lastElementChild;
      String($('#mm-pega').value).split('\n').map(s => s.split(/\t|;/).map(x => x.trim())).filter(p => p[0]).forEach(p => {
        const tr = plantilla.cloneNode(true); tr.querySelectorAll('input').forEach(i => i.value = ''); const s = n => tr.querySelector(`[name="${n}"]`);
        s('articulo').value = p[0]; s('cantidad').value = p[1] || ''; const u = (p[2] || 'ud').toLowerCase(); s('unidad').value = ['ud', 'kg', 'g', 'l', 'ml'].includes(u) ? u : 'ud';
        s('eur').value = p[3] || ''; s('stock_ini').value = p[4] || ''; s('stock_fin').value = p[5] || ''; tb.appendChild(tr); });
      [...tb.children].forEach(tr => { if (!tr.querySelector('[name="articulo"]').value && tb.children.length > 1) tr.remove(); });
      $('#mm-pega').value = ''; return; }
    const b = e.target.closest('[data-mmborra]'); if (b) { if (!confirm('¿Quitar lo pegado y volver al detalle diario?')) return;
      try { await api.borrarDoc(b.dataset.mmborra); await cargar(); } catch (ex) { alert(mensajeError(ex)); } }
  });
  document.addEventListener('submit', async e => {
    const fm = e.target; if (!fm.closest || !fm.closest('[data-sec="merma"]')) return; e.preventDefault(); if (TODOS()) return;
    const btn = fm.querySelector('[type=submit]'); btn.disabled = true;
    try {
      if (fm.id === 'mm-form-compras') { const prev = doc('merma-compras');
        await api.guardarDoc({ id: prev && prev.id, local: LOCAL, tipo: 'nota', titulo: 'Compras para merma ' + mes, datos: { clase: 'merma-compras', mes, lineas: leeCompras() } }); tab = 'cruce'; }
      else if (fm.dataset.mmventas) { const c = fm.dataset.mmventas; const prev = docVentas(c); const lineas = parseVentas(fm.querySelector('[name="pega"]').value);
        if (!lineas.length) { alert('No he encontrado líneas con unidades y producto.'); btn.disabled = false; return; }
        await api.guardarDoc({ id: prev && prev.id, local: LOCAL, tipo: 'nota', titulo: `Ventas ${CANALES[c]} ${mes}`, datos: { clase: 'merma-ventas', mes, canal: c, lineas } }); }
      await cargar();
    } catch (ex) { alert(mensajeError(ex)); btn.disabled = false; }
  });
  document.addEventListener('change', e => { if (e.target.id === 'mm-mes' && e.target.value) { mes = e.target.value; cargar(); } });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.merma = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
