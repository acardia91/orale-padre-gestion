/* ÓRALE PADRE · admin · Rentabilidad
   1) Cuenta de resultados del mes: ventas sin IVA por canal, costes variables (producto, comisiones,
      envases, tarjeta, promos de delivery) y fijos (los que pone el encargado en «Tus costes fijos»),
      cada uno en % de la venta y comparado con la horquilla habitual de un restaurante de comida rápida
      de calidad en España; punto de equilibrio, «de cada 100 €», simulador y recomendaciones.
   2) Subidas de precio: precio medio de cada producto mes a mes (Last App + TPV propio), subidas
      detectadas y las que se apunten a mano, con lo que han aportado y si han bajado las unidades.
   Los costes fijos y las subidas apuntadas se guardan en admin_docs (sólo encargados). */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pc = (a, b) => b ? a * 100 / b : 0;
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES') + ' €';
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const mesLargo = m => { const [y, n] = m.split('-').map(Number); return `${MESES[n - 1]} ${y}`; };
  const may = t => t.charAt(0).toUpperCase() + t.slice(1);

  // Costes fijos que se piden (€ al mes, sin IVA). grupo = fila de la cuenta de resultados.
  const FIJOS = [
    ['personal', 'Personal', 'Nóminas + Seguridad Social de todo el equipo (también extras y finiquitos del mes).'],
    ['alquiler', 'Alquiler', 'Renta del local + comunidad + IBI repercutido.'],
    ['suministros', 'Luz, agua y gas', 'Media mensual de las facturas.'],
    ['gestoria', 'Gestoría y asesoría', ''],
    ['seguros', 'Seguros', 'Prima anual ÷ 12.'],
    ['software', 'Software y TPV', 'TPV, Last App, web, dominios, apps…'],
    ['marketing', 'Marketing y publicidad', 'Redes, flyers, fotos, anuncios fuera de Uber/Glovo.'],
    ['mantenimiento', 'Mantenimiento y reparaciones', ''],
    ['limpieza', 'Limpieza y consumibles', 'Productos de limpieza, papel, uniformes…'],
    ['financiero', 'Préstamos y leasing', 'Cuotas de préstamos, renting de maquinaria.'],
    ['otros', 'Otros fijos', ''],
  ];
  // Horquillas de referencia (% sobre la venta sin IVA). Fuentes: medias de hostelería organizada en España
  // (Hostelería de España, Marcas de Restauración) y referencias habituales de food cost / prime cost en fast casual.
  const REF = {
    producto: { r: [26, 32], ideal: 30, txt: 'Food cost habitual 28–32 %; por debajo de 30 % es una buena carta.' },
    personal: { r: [24, 32], ideal: 28, txt: 'En comida rápida con servicio, 25–30 %; en mesa completa llega a 35 %.' },
    prime: { r: [50, 62], ideal: 58, txt: 'Producto + personal: por debajo del 60–62 % el negocio respira.' },
    alquiler: { r: [5, 10], ideal: 8, txt: 'Lo sano es 6–8 %; más del 10–12 % ahoga aunque se venda bien.' },
    suministros: { r: [2.5, 5], ideal: 4, txt: '3–5 %; con plancha y freidora, el gas/luz pesa más.' },
    comisiones: { r: [0, 16], ideal: 12, txt: 'Sobre la venta total; sobre lo vendido en delivery suele ser 25–32 %.' },
    envases: { r: [0, 3], ideal: 2, txt: 'Envases y bolsas: 2–4 % de lo vendido en delivery.' },
    marketing: { r: [1.5, 5], ideal: 3, txt: '2–5 % entre redes, anuncios y promos.' },
    admin: { r: [1.5, 4], ideal: 3, txt: 'Gestoría, seguros y software juntos: 2–4 %.' },
    mantenimiento: { r: [0.5, 2], ideal: 1.5, txt: '1–2 %.' },
    limpieza: { r: [0.5, 2], ideal: 1.5, txt: '1–2 %.' },
    financiero: { r: [0, 4], ideal: 2, txt: 'Hasta 3–4 % es asumible.' },
    resultado: { r: [10, 20], ideal: 15, txt: 'Resultado antes de impuestos y amortizaciones (EBITDA): 10–15 % bueno; más de 15 % muy bueno; menos de 5 % es zona de riesgo.' },
  };

  let LOCAL, LOCALES = [], tab = 'cuenta', mes = null, AJ = null, DOCS = {}, ULT = null, INV = { anios: 5, sinDup: false }, SIM = { precio: 0, fc: 0, ventas: 0, delivery: 0 };
  const ids = () => LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');
  const mesAnterior = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('sv-SE').slice(0, 7); };

  async function docsCostes() {
    await Promise.all(ids().map(async id => { if (DOCS[id] !== undefined) return;
      const ds = await api.docs(id).catch(() => []); DOCS[id] = { costes: ds.find(d => d.tipo === 'costes') || null, subidas: ds.filter(d => d.tipo === 'nota' && d.datos && d.datos.clase === 'subida_precio'),
        inversiones: ds.filter(d => d.tipo === 'nota' && d.datos && d.datos.clase === 'inversion') }; }));
  }

  async function cargar() {
    $('#rt-error').hidden = true;
    document.querySelectorAll('[data-rttab]').forEach(b => b.classList.toggle('activa', b.dataset.rttab === tab));
    $('#rt-mes').hidden = tab !== 'cuenta'; if (!mes) mes = mesAnterior(); $('#rt-mes').value = mes;
    $('#rt-cuerpo').classList.add('cargando');
    try {
      { AJ = await api.ajustesDelivery().catch(() => ({})); AJ = { uber: { comision_pct: 30, envase_eur: 0.5 }, glovo: { comision_pct: 30, envase_eur: 0.5 }, coste_pct_sin_detalle: 30, ...(AJ || {}) }; }
      await docsCostes();
      if (tab === 'cuenta') await cuenta();
      else if (tab === 'precios') await precios();
      else formCostes();
    } catch (ex) { console.error(ex); $('#rt-error').textContent = mensajeError(ex); $('#rt-error').hidden = false; }
    $('#rt-cuerpo').classList.remove('cargando');
  }

  /* ══════════ 1) Cuenta de resultados ══════════ */
  function costesDe(id) { const d = DOCS[id] && DOCS[id].costes; return (d && d.datos) || {}; }
  async function cuenta() {
    const [y, m] = mes.split('-').map(Number);
    const ini = `${mes}-01`, diasMes = new Date(y, m, 0).getDate();
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1); const ayerF = ayer.toLocaleDateString('sv-SE');
    let fin = `${mes}-${String(diasMes).padStart(2, '0')}`; if (fin > ayerF) fin = ayerF;
    if (fin < ini) { $('#rt-cuerpo').innerHTML = '<p class="nota">Este mes todavía no tiene días cerrados.</p>'; return; }
    const dias = Math.round((new Date(fin + 'T12:00') - new Date(ini + 'T12:00')) / 86400000) + 1;
    const parte = dias / diasMes;   // los fijos se prorratean si el mes no está completo
    const S = await window.OP.serieDiaria(ids(), ini, fin);
    const T = { local: 0, uber: 0, glovo: 0, n: { local: 0, uber: 0, glovo: 0 }, coste: 0, conCoste: 0, uNeto: 0, uConNeto: 0, promosG: 0, anunciosG: 0, promosU: 0, anunciosU: 0, comG: 0, comGn: 0 };
    const carG = (AJ.glovo && AJ.glovo.sin_comision) || null;   // periodo con 0 % de comisión en Glovo (p. ej. dic–ene)
    const enCarG = f => carG && f >= carG.desde && f <= carG.hasta;
    T.glovoCar = 0; T.glovoSinCom = 0;
    Object.entries(S).forEach(([f, o]) => { ['local', 'uber', 'glovo'].forEach(k => { T[k] += o[k].eur; T.n[k] += o[k].n; }); if (enCarG(f)) T.glovoCar += o.glovo.eur;
      T.coste += o.local.coste || 0; T.conCoste += o.local.conCoste || 0; T.uNeto += o.uber.neto || 0; T.uConNeto += o.uber.conNeto || 0;
      T.promosG += o.glovo.promos || 0; T.anunciosG += o.glovo.anuncios || 0; T.promosU += o.uber.promos || 0; T.anunciosU += o.uber.anuncios || 0; T.comG += o.glovo.comision || 0;
      if (!enCarG(f)) T.glovoSinCom += Math.max(0, o.glovo.eur - (o.glovo.conCom || 0)); });   // días sin comisión volcada: se estima, no se cuenta como 0
    const sin = v => v / 1.1;
    const V = { local: sin(T.local), uber: sin(T.uber), glovo: sin(T.glovo) }; V.deliv = V.uber + V.glovo; V.total = V.local + V.deliv;
    const PCT = +AJ.coste_pct_sin_detalle || 30;
    // Fijos y ajustes de cada local
    const F = {}; FIJOS.forEach(([k]) => F[k] = 0); let compras = 0, puntual = 0; const puntDet = []; let hayCompras = true, hayFijos = false, tarjetaPct = 0, envaseEur = null;
    ids().forEach(id => { const c = costesDe(id); const f = c.fijos || {};
      FIJOS.forEach(([k]) => { const v = +f[k] || 0; if (v) hayFijos = true; F[k] += v * 100 * parte; });
      ((c.puntuales && c.puntuales[mes]) || []).forEach(g => { const v = Math.round((+g.importe || 0) * 100); puntual += v; puntDet.push({ ...g, local: id, v }); });
      const cm = c.compras && +c.compras[mes]; if (cm) compras += cm * 100; else hayCompras = false;
      tarjetaPct = Math.max(tarjetaPct, +(c.tarjeta_pct ?? 0.5)); if (c.envase_eur != null && c.envase_eur !== '') envaseEur = +c.envase_eur; });
    // Producto: compras del mes si están apuntadas en todos los locales; si no, coste de escandallo + estimación.
    // En delivery la carta va más cara: su coste de producto se calcula sobre el precio de sala
    // (ventas ÷ recargo medido) con el mismo food cost que sale en local.
    const PCn = await window.OP.preciosCanal(ids(), 60).catch(() => null);
    const rU = PCn ? PCn.recargo.uber : 1, rG = PCn ? PCn.recargo.glovo : 1;
    const prodLocal = T.coste + Math.max(0, V.local - sin(T.conCoste)) * PCT / 100;
    const fcSala = V.local ? prodLocal * 100 / V.local : PCT;
    const prodU = V.uber / rU * fcSala / 100, prodG = V.glovo / rG * fcSala / 100;
    const prodEst = prodLocal + prodU + prodG;
    const producto = hayCompras && compras ? compras : prodEst;
    const kProd = prodEst ? producto / prodEst : 1;   // si hay compras reales, se reparten en la misma proporción
    const comU = T.uConNeto ? sin(T.uConNeto - T.uNeto) + Math.max(0, V.uber - sin(T.uConNeto)) * AJ.uber.comision_pct / 100 : V.uber * AJ.uber.comision_pct / 100;
    const comG = sin(T.comG) + sin(T.glovoSinCom) * AJ.glovo.comision_pct / 100;
    const promosDel = (T.uConNeto ? 0 : sin(T.promosU)) + sin(T.promosG) + T.anunciosG + (T.uConNeto ? 0 : T.anunciosU);
    const envU = T.n.uber * 100 * (envaseEur != null ? envaseEur : (AJ.uber.envase_eur ?? 0.5)), envG = T.n.glovo * 100 * (envaseEur != null ? envaseEur : (AJ.glovo.envase_eur ?? 0.5));
    const envases = envU + envG;
    const tarjeta = T.local * 0.7 * tarjetaPct / 100;
    const variables = producto + comU + comG + envases + tarjeta + promosDel;
    const fijos = Object.values(F).reduce((a, b) => a + b, 0);
    const margenC = V.total - variables, resultado = margenC - fijos - puntual;
    const mcPct = pc(margenC, V.total);
    const equilibrio = mcPct > 0 ? fijos / (mcPct / 100) : 0;
    const promU = (T.uConNeto ? 0 : sin(T.promosU) + T.anunciosU), promG = sin(T.promosG) + T.anunciosG;
    const C = {   // cuenta separada por canal (los fijos no son de ningún canal: se reparten sólo si se pide)
      local: { v: V.local, prod: prodLocal * kProd, com: 0, env: 0, prom: 0, tarj: tarjeta, n: T.n.local },
      uber: { v: V.uber, prod: prodU * kProd, com: comU, env: envU, prom: promU, tarj: 0, n: T.n.uber, r: rU },
      glovo: { v: V.glovo, prod: prodG * kProd, com: comG, env: envG, prom: promG, tarj: 0, n: T.n.glovo, r: rG } };
    Object.values(C).forEach(c => { c.var = c.prod + c.com + c.env + c.prom + c.tarj; c.mc = c.v - c.var; });
    const rDel = V.deliv ? V.deliv / (V.uber / rU + V.glovo / rG) : 1;
    ULT = { V, T, F, puntual, puntDet, producto, prodEst, compras: hayCompras && compras, comU, comG, promosDel, envases, tarjeta, variables, fijos, margenC, resultado, equilibrio, dias, diasMes, parte, hayFijos, PCT, C, PCn, rDel, fcSala };
    pintaCuenta();
  }

  /* Inversión de apertura (montaje, obra, mobiliario…): NO es un gasto del mes. Se reparte en años
     (amortización) y se enseña debajo del EBITDA, para no hundir la cuenta del mes en que se pagó. */
  function inversion() {
    const docs = ids().flatMap(id => (DOCS[id] && DOCS[id].inversiones) || []); if (!docs.length) return null;
    const lineas = docs.flatMap(d => (d.datos.lineas || []).map(l => ({ ...l, local: d.local })));
    const dup = docs.reduce((s, d) => s + (+d.datos.posible_duplicado || 0), 0) * 100;
    const conIva = lineas.reduce((s, l) => s + Math.round((+l.importe || 0) * 100), 0) - (INV.sinDup ? dup : 0);
    const base = conIva / 1.21, inicio = lineas.map(l => l.mes).sort()[0] || mes;
    const mensual = base / (INV.anios * 12); const activo = mes >= inicio;
    const porMes = {}; lineas.forEach(l => { porMes[l.mes] = (porMes[l.mes] || 0) + Math.round((+l.importe || 0) * 100); });
    return { docs, lineas, dup, conIva, base, inicio, mensual, activo, porMes, fuera: docs.flatMap(d => d.datos.fuera || []) };
  }
  function panelInversion() {
    const U = ULT, I = inversion(); if (!I) return '';
    const amortMes = I.activo ? I.mensual * U.parte : 0, despues = U.resultado - amortMes;
    const resMes = U.parte ? U.resultado / U.parte : 0; const meses = resMes > 0 ? Math.ceil(I.base / resMes) : 0;
    const mesTxt = m => new Date(m + '-15').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    const revisar = I.lineas.filter(l => l.estado === 'revisar');
    return `<div class="panel rt-inv"><div class="panel-cab"><h2>Inversión de apertura y amortización</h2>
        <div class="seg rt-seg" role="group" aria-label="Años para amortizar">${[3, 5, 7, 10].map(a => `<button type="button" class="b b-mini ${INV.anios === a ? 'activa' : ''}" data-rtinv="${a}">${a} años</button>`).join('')}</div></div>
      <p class="nota">Lo que costó montar el local no es un gasto de un mes: se reparte en ${INV.anios} años (amortización). Por eso no entra en los costes fijos ni en el EBITDA de arriba, y aquí se ve aparte.</p>
      <div class="pks">
        <div class="pk"><small>Invertido</small><b>${eur0(I.base)}</b><span>sin IVA · ${eur0(I.conIva)} con IVA (el IVA se recupera)</span></div>
        <div class="pk"><small>Amortización al mes</small><b>${eur0(I.mensual)}</b><span>${I.activo ? (U.parte < 1 ? `este mes, en proporción: ${eur0(amortMes)}` : `en ${INV.anios} años`) : 'el local aún no había abierto este mes'}</span></div>
        <div class="pk ${U.hayFijos ? (despues >= 0 ? 'bien' : 'mal') : ''}"><small>Resultado después de amortizar</small><b>${U.hayFijos ? eur0(despues) : '—'}</b><span>${U.hayFijos ? `EBITDA ${eur0(U.resultado)} − amortización ${eur0(amortMes)}` : 'Pon los costes fijos'}</span></div>
        <div class="pk"><small>Se recupera en</small><b>${!U.hayFijos ? '—' : meses ? meses + (meses === 1 ? ' mes' : ' meses') : 'no, de momento'}</b><span>${!U.hayFijos ? '' : meses ? `si cada mes gana como este (${eur0(resMes)} de EBITDA)` : 'este mes el EBITDA es negativo'}</span></div>
      </div>
      ${I.dup ? `<label class="rt-inv-dup"><input type="checkbox" data-rtinvdup ${INV.sinDup ? 'checked' : ''}> Quitar el posible pago repetido del rótulo (${eur0(I.dup)} con IVA) mientras se aclara</label>` : ''}
      <details class="rt-inv-det"><summary>Qué se pagó y cuándo (${I.lineas.length} gastos${revisar.length ? `, ${revisar.length} por revisar` : ''})</summary>
        <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Mes</th><th>Concepto</th><th>Proveedor</th><th class="num">Con IVA</th><th></th></tr></thead><tbody>
        ${Object.keys(I.porMes).sort().map(m => `<tr class="rt-tit"><td colspan="3">${esc(mesTxt(m))}</td><td class="num"><b>${eur0(I.porMes[m])}</b></td><td></td></tr>` +
          I.lineas.filter(l => l.mes === m).map(l => `<tr><td>${esc(l.fecha || '')}</td><td>${esc(l.concepto)}${l.nota ? `<small>${esc(l.nota)}</small>` : ''}</td><td>${esc(l.proveedor || '')}</td><td class="num">${eur0(Math.round(l.importe * 100))}</td><td>${l.estado === 'revisar' ? '<span class="tag oro">Revisar</span>' : l.estado === 'fechas' ? '<span class="tag">Fecha aprox.</span>' : ''}</td></tr>`).join('')).join('')}
        </tbody></table></div>
        ${I.fuera.length ? `<p class="nota">Fuera de la inversión: ${I.fuera.map(f => `${esc(f.concepto)} (${eur0(f.importe * 100)}): ${esc(f.motivo)}`).join(' · ')}.</p>` : ''}
      </details></div>`;
  }

  function pintaCuenta() {
    const U = ULT; const { V, F } = U; const tot = V.total;
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const resPct = pc(U.resultado, tot), prime = pc(U.producto + F.personal, tot);
    const nivelRes = !U.hayFijos ? '' : resPct >= 10 ? 'bien' : resPct >= 5 ? 'ojo' : 'mal';
    const avisoParcial = U.dias < U.diasMes ? `<p class="aviso aviso-suave">Mes en curso: ${U.dias} de ${U.diasMes} días. Los costes fijos se cuentan en proporción (${Math.round(U.parte * 100)} %).</p>` : '';
    const sinFijos = !U.hayFijos ? `<div class="rt-cta"><b>Falta lo más importante: tus costes fijos.</b><span>Sin personal, alquiler y suministros sólo se ve el margen tras producto y comisiones. Se rellena una vez y sirve para todos los meses.</span><button class="b b-ok" type="button" data-rttab="costes">Poner mis costes fijos</button></div>` : '';
    let html = avisoParcial + sinFijos + `<div class="pks">` +
      k('pk-hero', 'Ventas sin IVA', eur0(tot), `Local ${eur0(V.local)} · Uber ${eur0(V.uber)} · Glovo ${eur0(V.glovo)}`) +
      k('', 'Margen de contribución', eur0(U.margenC), `${p1(pc(U.margenC, tot))} % tras producto, comisiones y envases`) +
      k('', 'Costes fijos', U.hayFijos ? eur0(U.fijos) : '—', U.hayFijos ? `${p1(pc(U.fijos, tot))} % de la venta` : 'Sin apuntar') +
      k('pk-coste ' + nivelRes, 'Resultado (EBITDA)', U.hayFijos ? eur0(U.resultado) : '—', U.hayFijos ? `<em>${p1(resPct)} %</em> · objetivo 10–15 %` : 'Pon tus costes fijos') +
      k(prime > 62 ? 'an-ojo' : '', 'Prime cost', U.hayFijos && F.personal ? p1(prime) + ' %' : '—', 'Producto + personal · objetivo < 60–62 %') +
      k('', 'Punto de equilibrio', U.hayFijos && U.equilibrio ? eur0(U.equilibrio / U.parte) + '/mes' : '—', U.hayFijos && U.equilibrio ? `${eur0(U.equilibrio / U.parte / U.diasMes)} al día sin IVA · ${tot >= U.equilibrio ? `<b class="txt-bien">lo superas en ${eur0(tot - U.equilibrio)}</b>` : `<b class="txt-mal">faltan ${eur0(U.equilibrio - tot)}</b>`}` : '') + `</div>`;

    html += claves();
    // De cada 100 €
    const seg = [['Producto', U.producto, '#B5543F'], ['Personal', F.personal, '#1F7F86'], ['Comisiones delivery', U.comU + U.comG, '#2F6A9E'], ['Alquiler', F.alquiler, '#7A5C8E'],
      ['Promos y envases', U.promosDel + U.envases + U.tarjeta, '#D99A1C'], ['Otros fijos y puntuales', U.fijos + (U.puntual || 0) - F.personal - F.alquiler, '#8A7A7D']];
    const resto = tot - seg.reduce((s, x) => s + x[1], 0);
    html += `<div class="panel"><div class="panel-cab"><h2>De cada 100 € que vendes (sin IVA)</h2><span class="nota">${esc(may(mesLargo(mes)))}</span></div>
      <div class="rt-cien">${seg.filter(x => x[1] > 0).map(([n, v, c]) => `<i style="flex:${v};background:${c}" title="${esc(n)}: ${p1(pc(v, tot))} €"><span>${pc(v, tot) >= 6 ? p1(pc(v, tot)) : ''}</span></i>`).join('')}
        ${resto > 0 ? `<i class="rt-res" style="flex:${resto}"><span>${pc(resto, tot) >= 5 ? p1(pc(resto, tot)) : ''}</span></i>` : ''}</div>
      <ul class="rt-cien-ley">${seg.filter(x => x[1] > 0).map(([n, v, c]) => `<li><i style="background:${c}"></i>${esc(n)}<b>${p1(pc(v, tot))} €</b></li>`).join('')}
        <li><i class="rt-res"></i>${U.hayFijos ? 'Te queda' : 'Queda para fijos y beneficio'}<b class="${resto >= 0 ? 'txt-bien' : 'txt-mal'}">${p1(pc(resto, tot))} €</b></li></ul>
      ${resto < 0 ? '<p class="nota txt-mal">Los costes superan a las ventas este mes: cada 100 € vendidos cuestan más de 100 €.</p>' : ''}</div>`;

    // Tabla con referencia
    const fila = (concepto, v, ref, nota, sub = false, base = tot) => {
      const p = pc(v, base); const R = REF[ref]; let est = '', barra = '';
      if (R && v) { const [a, b] = R.r; const max = Math.max(b * 1.6, p * 1.1, 10);
        est = ref === 'resultado' ? (p >= a ? 'bien' : p >= 5 ? 'ojo' : 'mal') : (p <= b ? (p < a * 0.6 && ['personal', 'producto'].includes(ref) ? 'ojo' : 'bien') : p <= b * 1.15 ? 'ojo' : 'mal');
        barra = `<div class="rt-ref"><span class="rt-zona" style="left:${pc(a, max)}%;width:${pc(b - a, max)}%"></span><span class="rt-marca ${est}" style="left:${Math.min(100, pc(p, max))}%"></span></div><small>ref. ${p1(a)}–${p1(b)} %</small>`; }
      return `<tr class="${sub ? 'rt-sub' : ''}"><td>${sub ? '' : '<b>'}${esc(concepto)}${sub ? '' : '</b>'}${nota ? `<small>${nota}</small>` : ''}</td><td class="num">${v ? eur0(v) : '—'}</td><td class="num">${v ? p1(p) + ' %' : ''}</td><td class="rt-col-ref">${barra}</td><td>${est ? `<span class="tag ${est === 'bien' ? 'verde' : est === 'ojo' ? 'oro' : 'rojo'}">${est === 'bien' ? 'En rango' : est === 'ojo' ? 'Vigilar' : 'Alto'}</span>` : ''}</td></tr>`;
    };
    const fAdmin = F.gestoria + F.seguros + F.software;
    html += `<div class="panel"><div class="panel-cab"><h2>Cuenta de resultados · ${esc(mesLargo(mes))}</h2><span class="nota">${U.dias} días · todo sin IVA</span></div><div class="tabla-wrap"><table class="tabla rt-tabla">
      <thead><tr><th>Concepto</th><th class="num">€</th><th class="num">% venta</th><th>Frente al sector</th><th></th></tr></thead><tbody>
      <tr class="rt-tit"><td colspan="5">Ventas</td></tr>
      ${fila('Local (sala, web y Last App)', V.local, null, `${U.T.n.local} tickets`, true)}${fila('Uber Eats', V.uber, null, `${U.T.n.uber} pedidos`, true)}${fila('Glovo', V.glovo, null, `${U.T.n.glovo} pedidos`, true)}
      <tr class="rt-total"><td><b>Total ventas</b></td><td class="num"><b>${eur0(tot)}</b></td><td class="num">100 %</td><td></td><td></td></tr>
      <tr class="rt-tit"><td colspan="5">Costes variables (suben y bajan con lo que vendes)</td></tr>
      ${fila('Producto (materia prima)', U.producto, 'producto', U.compras ? 'Compras del mes apuntadas' : `Estimado: escandallos + ${U.PCT} % en lo que no tiene coste; el delivery, al precio de sala · <a href="#" data-rttab="costes">apunta las compras reales</a>`)}
      ${fila('Comisiones Uber Eats', U.comU, null, V.uber ? `${p1(pc(U.comU, V.uber))} % de lo vendido en Uber` : '', true)}
      ${fila('Comisiones Glovo', U.comG, null, V.glovo ? `${p1(pc(U.comG, V.glovo))} % de lo vendido en Glovo` : '', true)}
      ${fila('Comisiones delivery (total)', U.comU + U.comG, 'comisiones', V.deliv ? `${p1(pc(U.comU + U.comG, V.deliv))} % de lo vendido en delivery` : '')}
      ${fila('Promos y anuncios de delivery', U.promosDel, null, 'Lo que pagáis vosotros en descuentos y anuncios de Uber/Glovo')}
      ${fila('Envases y bolsas', U.envases, 'envases', `${U.T.n.uber + U.T.n.glovo} pedidos`)}
      ${fila('Comisión de tarjeta', U.tarjeta, null, 'Estimada sobre el 70 % de lo cobrado en local')}
      <tr class="rt-total"><td><b>Margen de contribución</b></td><td class="num"><b>${eur0(U.margenC)}</b></td><td class="num">${p1(pc(U.margenC, tot))} %</td><td></td><td></td></tr>
      <tr class="rt-tit"><td colspan="5">Costes fijos (se pagan vendas o no)${U.parte < 1 ? ` · prorrateados ${Math.round(U.parte * 100)} %` : ''}</td></tr>
      ${U.hayFijos ? fila('Personal', F.personal, 'personal', '') + fila('Alquiler', F.alquiler, 'alquiler', '') + fila('Luz, agua y gas', F.suministros, 'suministros', '') +
        fila('Gestoría, seguros y software', fAdmin, 'admin', '') + fila('Marketing', F.marketing, 'marketing', '') + fila('Mantenimiento', F.mantenimiento, 'mantenimiento', '') +
        fila('Limpieza y consumibles', F.limpieza, 'limpieza', '') + fila('Préstamos y leasing', F.financiero, 'financiero', '') + fila('Otros', F.otros, null, '') +
        `<tr class="rt-total"><td><b>Total fijos</b></td><td class="num"><b>${eur0(U.fijos)}</b></td><td class="num">${p1(pc(U.fijos, tot))} %</td><td></td><td></td></tr>` +
        (U.puntual ? `<tr class="rt-tit"><td colspan="5">Gastos puntuales de este mes (no se repiten cada mes)</td></tr>` +
          (() => { const g = {}; U.puntDet.forEach(d => { const k = d.concepto; g[k] = g[k] || { v: 0, nota: d.nota }; g[k].v += d.v; }); return Object.entries(g).sort((a, b) => b[1].v - a[1].v).map(([k, d]) => fila(k, d.v, null, d.nota ? esc(d.nota) : '', true)).join(''); })() +
          `<tr class="rt-total"><td><b>Total puntuales</b></td><td class="num"><b>${eur0(U.puntual)}</b></td><td class="num">${p1(pc(U.puntual, tot))} %</td><td></td><td></td></tr>` : '')
        : '<tr><td colspan="5" class="nota">Sin apuntar todavía. <a href="#" data-rttab="costes">Ponlos aquí</a>.</td></tr>'}
      ${U.hayFijos ? `<tr class="rt-tit"><td colspan="5">Resultado</td></tr>${fila('Prime cost (producto + personal)', U.producto + F.personal, 'prime', 'El indicador que más miran los grupos de restauración')}
        ${fila('Resultado antes de impuestos (EBITDA)', U.resultado, 'resultado', 'Sin amortizaciones ni impuesto de sociedades')}
        ${(() => { const I = inversion(); if (!I || !I.activo) return ''; const am = I.mensual * U.parte;
          return fila('Amortización de la apertura', am, '', `Montaje repartido en ${INV.anios} años · <a href="#" data-rtinvver>ver detalle</a>`, true) + fila('Resultado después de amortizar', U.resultado - am, '', 'Lo que queda contando lo invertido en abrir'); })()}` : ''}
      </tbody></table></div></div>`;

    html += panelCanales();
    html += panelInversion();

    // Simulador
    html += `<div class="panel rt-sim"><div class="panel-cab"><h2>¿Y si…? Simulador</h2><span class="nota">Mueve las palancas y mira cómo cambia el resultado del mes</span></div>
      <div class="rt-sim-ctrl">
        <label>Subir precios <b id="rt-s-precio-v"></b><input type="range" min="0" max="10" step="0.5" value="${SIM.precio}" data-rtsim="precio"></label>
        <label>Bajar food cost <b id="rt-s-fc-v"></b><input type="range" min="0" max="5" step="0.5" value="${SIM.fc}" data-rtsim="fc"></label>
        <label>Más ventas <b id="rt-s-ventas-v"></b><input type="range" min="-20" max="30" step="1" value="${SIM.ventas}" data-rtsim="ventas"></label>
        <label>Pasar delivery a local <b id="rt-s-delivery-v"></b><input type="range" min="0" max="30" step="1" value="${SIM.delivery}" data-rtsim="delivery"></label>
      </div><div class="rt-sim-res" id="rt-sim-res"></div></div>`;

    // Recomendaciones
    html += `<div class="panel"><h2>Qué haría yo con estos números</h2><div class="rt-recos">${recos().map(r => `<div class="rt-reco ${r.n}"><b>${r.t}</b><p>${r.d}</p></div>`).join('')}</div>
      <p class="nota">Las horquillas son orientativas para un restaurante de comida rápida de calidad con sala y delivery. ${Object.entries({ producto: 1, personal: 1, alquiler: 1, resultado: 1 }).map(([k]) => esc(REF[k].txt)).join(' ')}</p></div>`;
    $('#rt-cuerpo').innerHTML = html + '<div id="rt-claves" class="cv-bloque"></div>';
    simula();
    if (window.OP.claves) { const C = window.OP.claves; C.locales(LOCALES); C.pinta($('#rt-claves'), ids(), 28, D => { const L = C.tiras(C.hallazgos(D), 'rentabilidad', 3), R = C.consejos(C.deSec(C.decisiones(D), 'rentabilidad', 2), 'Precio y carta, con un estudio detrás'); return L || R ? `<div class="cv-cab"><div><h2>Lo que pasa ahora mismo</h2><p class="nota">${C.pie(D)}</p></div></div>${L}${R}` : ''; }); }
  }

  // Lo que deja un pedido medio, qué palanca mueve más y cuántos días hacen falta para pagar los fijos
  function claves() {
    const C = window.OP.claves, U = ULT; if (!C || !U.V.total) return ''; const N = { local: ['Sala y web', 'ticket'], uber: ['Uber Eats', 'pedido'], glovo: ['Glovo', 'pedido'] };
    const cs = Object.entries(U.C).filter(([, c]) => c.n > 0), mx = Math.max(...cs.map(([, c]) => c.v / c.n));
    const pedido = cs.map(([k, c]) => { const u = x => x / c.n, L = [['Producto', u(c.prod), '#B5543F'], ['Comisión', u(c.com), '#2F6A9E'], ['Envases, promos y tarjeta', u(c.env + c.prom + c.tarj), '#D99A1C']], q = u(c.mc);
      return `<div class="rt-ped"><div><b>${N[k][0]}</b><small>${euros(Math.round(u(c.v)))} sin IVA</small></div><div class="rt-ped-b" style="width:${pc(u(c.v), mx)}%">${L.filter(x => x[1] > 0).map(([n, v, col]) => `<i style="flex:${v};background:${col}" data-tt="${n}: ${euros(Math.round(v))}"></i>`).join('')}${q > 0 ? `<i class="q" style="flex:${q}" data-tt="Queda: ${euros(Math.round(q))}"></i>` : ''}</div><strong class="${q >= 0 ? 'txt-bien' : 'txt-mal'}">${euros(Math.round(q))}</strong></div>`; }).join('');
    // Palancas al mes, si todo lo demás sigue igual
    const m = 1 / U.parte, del = ['uber', 'glovo'].map(k => U.C[k]), comPct = U.V.deliv ? (U.comU + U.comG) / U.V.deliv : 0;
    const pasa = del.reduce((s, c) => s + (c.n ? c.n * 0.1 * ((c.v / (c.r || 1) - c.prod) / c.n - c.mc / c.n) : 0), 0);
    const P = [['Subir un 3 % los precios', (U.V.local + U.V.deliv * (1 - comPct)) * 0.03, 'sin perder pedidos'], ['Bajar 1 punto el food cost', U.V.total * 0.01, 'ración, merma o proveedor'], ['Vender un 5 % más', U.margenC * 0.05, 'mismos fijos'],
      ['Añadir 1 € a cada ticket del local', U.C.local.n * 100 / 1.1 * (1 - U.fcSala / 100), 'bebida, extra o postre'], ...(U.V.deliv ? [['Pasar 1 de cada 10 pedidos de delivery a recogida', pasa, 'a precio de sala']] : [])].map(([n, v, s]) => ({ n, v: v * m, s })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const alDia = U.V.total / U.dias, dEq = U.hayFijos && U.equilibrio && alDia ? U.equilibrio / U.parte / alDia : null;
    const dias = dEq == null ? `<p class="nota">Con tus costes fijos apuntados, aquí verás cuántos días del mes trabajas para pagarlos y desde cuál empiezas a ganar.</p><button class="b b-ok" type="button" data-rttab="costes">Poner mis costes fijos</button>`
      : `<p class="rt-dias-t">${dEq <= U.diasMes ? `Los primeros <b>${Math.ceil(dEq)} días</b> pagan los gastos. Desde el ${Math.min(U.diasMes, Math.ceil(dEq) + 1)}, ganas.` : `Al ritmo actual harían falta <b>${Math.ceil(dEq)} días</b> y el mes tiene ${U.diasMes}.`}</p><div class="rt-dias" aria-hidden="true">${Array.from({ length: U.diasMes }, (_, i) => `<i class="${i < dEq ? '' : 'g'}" data-tt="Día ${i + 1}: ${i < dEq ? 'para pagar gastos' : 'para ganar'}"></i>`).join('')}</div><p class="nota">Con una venta media de ${eur0(alDia)} al día sin IVA. Sin contar los gastos puntuales del mes.</p>`;
    return `<div class="cv-fila"><div class="panel"><h2>Qué deja un pedido medio</h2><p class="nota">Antes de personal, alquiler y demás fijos</p>${pedido}<div class="ev-ley"><span><i style="background:#B5543F"></i>Producto</span><span><i style="background:#2F6A9E"></i>Comisión</span><span><i style="background:#D99A1C"></i>Envases, promos y tarjeta</span><span><i style="background:var(--nopal)"></i>Queda</span></div></div>
      <div class="panel"><h2>Qué palanca mueve más</h2><p class="nota">Euros más al mes si lo demás no cambia</p>${C.V.linea(P.map(x => ({ ...x, c: 'var(--nopal)' })), v => '+' + eur0(v)).replace('cv-lineas', 'cv-lineas ancha')}</div></div>
      <div class="panel"><h2>Para quién trabajas cada día</h2>${dias}</div>`;
  }
  /* Sala, Uber y Glovo por separado (o juntos). En delivery la carta va más cara, así que el coste
     de producto de cada pedido es el mismo que en sala pero sobre un precio mayor; a cambio paga
     comisión, envases y promos. Los fijos se pueden repartir por ventas para ver el resultado de cada canal. */
  let VCANAL = 'separados', FIJOS_CANAL = false;
  function panelCanales() {
    const U = ULT; if (!U || !U.C) return '';
    const C = U.C, tot = U.V.total; const cols = VCANAL === 'separados' ? ['local', 'uber', 'glovo'] : ['local', 'deliv'];
    const g = k => k === 'deliv' ? ['uber', 'glovo'].reduce((o, c) => { Object.keys(C[c]).forEach(x => { if (typeof C[c][x] === 'number' && x !== 'r') o[x] = (o[x] || 0) + C[c][x]; }); return o; }, {}) : C[k];
    const NOM = { local: 'Sala, web y Last App', uber: 'Uber Eats', glovo: 'Glovo', deliv: 'Delivery (Uber + Glovo)' };
    const fijoDe = c => FIJOS_CANAL && U.hayFijos && tot ? (U.fijos + (U.puntual || 0)) * c.v / tot : 0;
    const celda = (c, x, signo = '−') => `<td class="num">${c[x] ? (signo + ' ' + eur0(c[x])) : '—'}${c.v && c[x] ? `<small>${p1(pc(c[x], c.v))} %</small>` : ''}</td>`;
    const filaC = (t, x, nota) => `<tr><td>${t}${nota ? `<small>${nota}</small>` : ''}</td>${cols.map(k => celda(g(k), x)).join('')}${celda({ v: tot, [x]: cols.reduce((s, k) => s + (g(k)[x] || 0), 0) }, x)}</tr>`;
    const rec = U.PCn ? window.OP.textoRecargo(U.PCn) : '';
    const total = { v: tot, mc: U.margenC };
    return `<div class="panel rt-canales"><div class="panel-cab"><h2>Cada canal por separado</h2>
        <div class="seg rt-seg" role="group" aria-label="Cómo ver los canales">
          <button type="button" data-rtcanal="separados" class="b b-mini ${VCANAL === 'separados' ? 'activa' : ''}">Sala · Uber · Glovo</button>
          <button type="button" data-rtcanal="juntos" class="b b-mini ${VCANAL === 'juntos' ? 'activa' : ''}">Sala · Delivery</button>
          <button type="button" data-rtfijos="1" class="b b-mini ${FIJOS_CANAL ? 'activa' : ''}" ${U.hayFijos ? '' : 'disabled title="Pon antes tus costes fijos"'}>${FIJOS_CANAL ? '✓ ' : ''}Repartir fijos</button></div></div>
      <div class="tabla-wrap"><table class="tabla rt-tabla rt-tcanal"><thead><tr><th></th>${cols.map(k => `<th class="num">${NOM[k]}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
        <tr><td><b>Ventas sin IVA</b></td>${cols.map(k => { const c = g(k); return `<td class="num"><b>${eur0(c.v || 0)}</b><small>${p1(pc(c.v, tot))} % del total · ${c.n || 0} ${k === 'local' ? 'tickets' : 'pedidos'}</small></td>`; }).join('')}<td class="num"><b>${eur0(tot)}</b></td></tr>
        ${filaC('Producto', 'prod', 'Mismo coste por plato en todos los canales')}
        ${filaC('Comisión de la plataforma', 'com')}
        ${filaC('Envases y bolsas', 'env')}
        ${filaC('Promos y anuncios', 'prom')}
        ${filaC('Comisión de tarjeta', 'tarj')}
        <tr class="rt-total"><td><b>Margen de contribución</b><small>Lo que deja cada canal para pagar los fijos</small></td>${cols.map(k => { const c = g(k); return `<td class="num"><b class="${c.mc >= 0 ? 'txt-bien' : 'txt-mal'}">${eur0(c.mc || 0)}</b><small>${p1(pc(c.mc, c.v))} %${c.n ? ' · ' + euros(Math.round(c.mc / c.n)) + ' por ' + (k === 'local' ? 'ticket' : 'pedido') : ''}</small></td>`; }).join('')}<td class="num"><b>${eur0(U.margenC)}</b><small>${p1(pc(U.margenC, tot))} %</small></td></tr>
        ${FIJOS_CANAL && U.hayFijos ? `<tr><td>Fijos repartidos<small>En proporción a lo que vende cada canal</small></td>${cols.map(k => { const c = g(k); return `<td class="num">− ${eur0(fijoDe(c))}</td>`; }).join('')}<td class="num">− ${eur0(U.fijos + (U.puntual || 0))}</td></tr>
        <tr class="rt-total"><td><b>Resultado del canal</b></td>${cols.map(k => { const c = g(k); const r = c.mc - fijoDe(c); return `<td class="num"><b class="${r >= 0 ? 'txt-bien' : 'txt-mal'}">${eur0(r)}</b><small>${p1(pc(r, c.v))} %</small></td>`; }).join('')}<td class="num"><b>${eur0(U.resultado)}</b><small>${p1(pc(U.resultado, tot))} %</small></td></tr>` : ''}
      </tbody></table></div>
      <p class="nota">${rec ? `Precio en delivery: ${esc(rec)} (lo cobrado por producto en los últimos 60 días frente a la carta del local). ` : ''}Por eso el food cost de delivery sale más bajo (${p1(pc(g('uber').prod + g('glovo').prod, U.V.deliv))} % frente a ${p1(pc(C.local.prod, C.local.v))} % en sala): el plato cuesta lo mismo, pero se vende más caro. A cambio paga comisión, envases y promos.</p></div>`;
  }

  function simula() {
    const U = ULT; if (!U || !$('#rt-sim-res')) return;
    const fmtS = { precio: v => `+${p1(v)} %`, fc: v => `−${p1(v)} pt`, ventas: v => `${v >= 0 ? '+' : ''}${v} %`, delivery: v => `${v} %` };
    Object.keys(SIM).forEach(k => { const el = $(`#rt-s-${k}-v`); if (el) el.textContent = fmtS[k](SIM[k]); });
    const vol = 1 + SIM.ventas / 100, pr = 1 + SIM.precio / 100;
    const mover = U.V.deliv * SIM.delivery / 100;   // ventas de delivery que se hacen en local (sin comisión ni envase)
    const comPct = U.V.deliv ? (U.comU + U.comG + U.envases + U.promosDel) / U.V.deliv : 0;
    const V2 = (U.V.total - mover + mover / (U.rDel || 1)) * vol * pr;   // en sala se cobra el precio de sala, más bajo
    const prodPct = pc(U.producto, U.V.total) - SIM.fc;
    const prod2 = U.V.total * vol * prodPct / 100;   // la subida de precio no sube el coste
    const var2 = prod2 + (U.V.deliv - mover) * vol * comPct + U.tarjeta * vol * pr;
    const res2 = V2 - var2 - U.fijos - (U.puntual || 0);
    const d = res2 - U.resultado;
    $('#rt-sim-res').innerHTML = `<div><small>Ventas</small><b>${eur0(V2)}</b></div><div><small>Margen de contribución</small><b>${eur0(V2 - var2)}</b><span>${p1(pc(V2 - var2, V2))} %</span></div>
      <div><small>Resultado</small><b class="${res2 >= 0 ? 'txt-bien' : 'txt-mal'}">${U.hayFijos ? eur0(res2) : '—'}</b><span>${U.hayFijos ? p1(pc(res2, V2)) + ' %' : 'faltan fijos'}</span></div>
      <div class="rt-sim-d"><small>Diferencia</small><b class="${d >= 0 ? 'txt-bien' : 'txt-mal'}">${d >= 0 ? '+' : '−'}${eur0(Math.abs(d))}</b><span>al mes · ${d >= 0 ? '+' : '−'}${eur0(Math.abs(d) * 12 / U.parte)} al año</span></div>`;
  }

  function recos() {
    const U = ULT; const { V, F } = U; const tot = V.total; const out = [];
    const fc = pc(U.producto, tot), per = pc(F.personal, tot), alq = pc(F.alquiler, tot), res = pc(U.resultado, tot), dl = pc(V.deliv, tot);
    if (!U.hayFijos) out.push({ n: 'ojo', t: 'Apunta tus costes fijos', d: 'Con personal, alquiler y suministros sabrás el beneficio real, el punto de equilibrio y qué días no cubren costes. Son 5 minutos y se quedan guardados.' });
    if (!U.compras) out.push({ n: 'idea', t: 'Pon las compras reales del mes', d: `El coste de producto está estimado (${p1(fc)} %). Si apuntas el total de facturas de proveedores del mes (sin IVA) en «Tus costes fijos», el % será exacto y verás la merma real: la diferencia entre lo que compras y lo que dice el escandallo.` });
    if (fc > 32) out.push({ n: 'mal', t: `Food cost alto: ${p1(fc)} %`, d: `Cada punto por encima del 30 % son ${eur0(tot / 100)} al mes. Revisa en Escandallos los 5 productos que más vendes, gramajes (salsas y proteína son lo que más se dispara), mermas de fin de día y precios de proveedor; renegocia o pide 2 presupuestos al año.` });
    else if (fc) out.push({ n: 'bien', t: `Food cost en rango: ${p1(fc)} %`, d: 'Mantén la revisión mensual de escandallos cuando suba un proveedor. Lo ideal es actualizar el coste de cada plato al cambiar la factura.' });
    if (U.hayFijos && F.personal) {
      if (per > 32) out.push({ n: 'mal', t: `Personal pesa mucho: ${p1(per)} %`, d: `La clave es la venta por hora trabajada: en fast casual se busca 45–60 € sin IVA por hora de equipo. Ajusta turnos a la curva de ventas (Panel → Evolución muestra los días flojos), cuadra la apertura con cocina mínima y refuerza sólo viernes noche y fin de semana.` });
      else if (per < 20) out.push({ n: 'ojo', t: `Personal muy bajo: ${p1(per)} %`, d: 'Puede estar bien, pero vigila que no se resienta el servicio (tiempos de espera, reseñas) ni la limpieza; si el equipo va al límite, se nota en las valoraciones.' });
      const prime = pc(U.producto + F.personal, tot);
      if (prime > 62) out.push({ n: 'mal', t: `Prime cost ${p1(prime)} %`, d: 'Producto + personal por encima del 62 % deja poco para alquiler y beneficio. Ataca primero el que más se aleje de su horquilla.' });
    }
    if (U.hayFijos && alq > 10) out.push({ n: 'ojo', t: `Alquiler ${p1(alq)} % de la venta`, d: `Para que el alquiler pese un 8 %, este local debería vender ${eur0(F.alquiler / 0.08 / U.parte)} al mes sin IVA. Más venta en horas muertas (desayunos, menús de mediodía, recogida) es la forma de diluirlo.` });
    if (V.deliv) { const com = pc(U.comU + U.comG + U.envases + U.promosDel, V.deliv);
      out.push({ n: com > 38 ? 'mal' : 'idea', t: `Delivery: se va el ${p1(com)} % de cada pedido`, d: `Es el ${p1(dl)} % de tu venta. Sube los precios en Uber/Glovo un 15–20 % sobre la carta de sala (es lo habitual y la plataforma lo permite), empuja combos con bebida y postre para subir el ticket, y mueve clientes habituales a la web de recogida (sin comisión): tarjeta con QR en cada bolsa con un descuento para el primer pedido directo.` }); }
    if (U.hayFijos) {
      if (res < 5) out.push({ n: 'mal', t: `Resultado ${p1(res)} %: zona de riesgo`, d: `Con el simulador verás qué palanca mueve más: normalmente subir precios un 3–4 % de forma escalonada y bajar 1–2 puntos de food cost dan más que vender más, porque no traen más coste.` });
      else if (res < 10) out.push({ n: 'ojo', t: `Resultado ${p1(res)} %: mejorable`, d: 'Estás por encima de cubrir costes, pero lejos del 10–15 % que da colchón para invertir. Revisa precios de los productos estrella (aguantan subidas) y los días flojos.' });
      else out.push({ n: 'bien', t: `Resultado ${p1(res)} %: buen mes`, d: 'Guarda colchón para enero–febrero, que suelen ser los meses más flojos en Sevilla, y para reponer maquinaria.' });
      if (U.equilibrio) out.push({ n: 'idea', t: `Necesitas ${eur0(U.equilibrio / U.parte / U.diasMes)} al día para cubrir costes`, d: `Es tu punto de equilibrio sin IVA. Cualquier día por debajo pierde dinero; en Marketing verás qué días de la semana suelen quedarse cortos para atacarlos con promos.` });
    }
    return out;
  }

  /* ══════════ 2) Tus costes fijos (formulario) ══════════ */
  function formCostes() {
    const meses = []; { const d = new Date(); d.setDate(1); for (let i = 0; i < 6; i++) { meses.push(d.toLocaleDateString('sv-SE').slice(0, 7)); d.setMonth(d.getMonth() - 1); } }
    $('#rt-cuerpo').innerHTML = `<p class="nota">Pon lo que pagas <b>al mes, sin IVA</b>. Se guarda por local y sirve para todos los meses (si algo cambia, lo actualizas). Sólo lo ven los encargados.</p>` +
      ids().map(id => { const c = costesDe(id); const f = c.fijos || {}; const cm = c.compras || {};
        return `<form class="panel rt-form" data-rtlocal="${esc(id)}"><div class="panel-cab"><h2>${esc(nombreLocal(id))}</h2><span class="nota" data-rtguardado>${DOCS[id] && DOCS[id].costes ? 'Guardado el ' + new Date(DOCS[id].costes.actualizado).toLocaleDateString('es-ES') : 'Sin guardar todavía'}</span></div>
          <h3>Costes fijos al mes</h3><div class="rt-campos">${FIJOS.map(([k, n, ayuda]) => `<label>${esc(n)}<span class="rt-eur"><input type="number" min="0" step="10" name="${k}" value="${f[k] ?? ''}" placeholder="0"><i>€</i></span>${ayuda ? `<small>${esc(ayuda)}</small>` : ''}</label>`).join('')}</div>
          <h3>Compras de producto por mes <small>(total de facturas de proveedores sin IVA; si lo pones, el food cost es exacto)</small></h3>
          <div class="rt-campos">${meses.map(m => `<label>${esc(may(mesLargo(m)))}<span class="rt-eur"><input type="number" min="0" step="10" name="compras_${m}" value="${cm[m] ?? ''}" placeholder="—"><i>€</i></span></label>`).join('')}</div>
          <h3>Ajustes</h3><div class="rt-campos">
            <label>Comisión del datáfono<span class="rt-eur"><input type="number" min="0" max="5" step="0.05" name="tarjeta_pct" value="${c.tarjeta_pct ?? 0.5}"><i>%</i></span></label>
            <label>Envase y bolsa por pedido de delivery<span class="rt-eur"><input type="number" min="0" max="5" step="0.05" name="envase_eur" value="${c.envase_eur ?? ''}" placeholder="${((AJ.uber.envase_eur || 0.5) + (AJ.glovo.envase_eur || 0.5)) / 2}"><i>€</i></span></label></div>
          <p><button class="b b-ok" type="submit">Guardar ${esc(nombreLocal(id))}</button></p></form>`; }).join('');
  }
  document.addEventListener('submit', async e => {
    const fm = e.target.closest && e.target.closest('.rt-form'); if (!fm) return; e.preventDefault();
    const id = fm.dataset.rtlocal; const fd = new FormData(fm); const datos = { ...(costesDe(id) || {}), fijos: {}, compras: { ...((costesDe(id) || {}).compras || {}) } };
    for (const [k, v] of fd.entries()) { if (k.startsWith('compras_')) { const m = k.slice(8); if (v === '') delete datos.compras[m]; else datos.compras[m] = +v; } else if (FIJOS.some(([f]) => f === k)) { if (v !== '') datos.fijos[k] = +v; } else datos[k] = v === '' ? null : +v; }
    const btn = fm.querySelector('button[type=submit]'); btn.disabled = true;
    try { const prev = DOCS[id] && DOCS[id].costes; const r = await api.guardarDoc({ id: prev && prev.id, local: id, tipo: 'costes', titulo: 'Costes fijos', datos });
      DOCS[id].costes = r; fm.querySelector('[data-rtguardado]').textContent = 'Guardado ahora'; btn.textContent = '✓ Guardado'; setTimeout(() => { btn.textContent = 'Guardar ' + nombreLocal(id); }, 1800); }
    catch (ex) { alert(mensajeError(ex)); }
    btn.disabled = false;
  });

  /* ══════════ 3) Subidas de precio ══════════ */
  async function precios() {
    const desde = new Date(new Date().getFullYear(), 0, 1), hasta = new Date(); hasta.setDate(hasta.getDate() + 1);
    const P = new Map();   // clave → { nombre, meses: { 'AAAA-MM': {uds, imp} }, locales:Set }
    const pon = (nombre, m, uds, imp, local) => { if (!uds || !imp || /^(a nombre|varios|descuento|propina)/i.test(nombre)) return; const k = norm(nombre); if (!k) return;
      const p = P.get(k) || { nombre, meses: {}, locales: new Set() }; const x = p.meses[m] = p.meses[m] || { uds: 0, imp: 0 }; x.uds += uds; x.imp += imp; p.locales.add(local); P.set(k, p); };
    await Promise.all(ids().map(async id => {
      // Last App (San Luis, Remedios, Sevilla Este) trae productos por periodo; Tomares, sus tickets del TPV propio.
      const pr = await api.productosImportados(id, desde.toISOString(), hasta.toISOString()).catch(() => []);
      const ts = await api.ticketsEntre(id, desde.toISOString(), hasta.toISOString()).catch(() => []);
      pr.forEach(r => pon(r.producto, String(r.desde).slice(0, 7), +r.unidades, +r.importe, id));
      ts.forEach(t => { const m = new Date(t.fecha).toLocaleDateString('sv-SE').slice(0, 7); (t.lineas || []).forEach(l => pon(l.nombre, m, +l.cantidad, (+l.unitario) * (+l.cantidad), id)); });
    }));
    const subidasMano = ids().flatMap(id => (DOCS[id] && DOCS[id].subidas) || []).map(d => ({ ...d.datos, id: d.id, local: d.local }));
    const mesesTodos = [...new Set([...P.values()].flatMap(p => Object.keys(p.meses)))].sort();
    const hoyM = new Date().toLocaleDateString('sv-SE').slice(0, 7);
    const diasMes = m => m === hoyM ? new Date().getDate() - 1 || 1 : new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
    // Detecta subidas: precio medio del primer mes frente al último (≥ 2 % y ≥ 0,20 €)
    const filas = [...P.values()].map(p => {
      const ms = Object.keys(p.meses).sort(); const precio = m => p.meses[m].imp / p.meses[m].uds;
      const p0 = precio(ms[0]), p1v = precio(ms[ms.length - 1]);
      const udsDia = m => p.meses[m].uds / diasMes(m);
      let cambio = null; for (const m of ms.slice(1)) if (precio(m) >= p0 * 1.02 && precio(m) - p0 >= 20) { cambio = m; break; }
      const antes = cambio ? ms.filter(m => m < cambio) : [], despues = cambio ? ms.filter(m => m >= cambio) : [];
      const media = a => a.length ? a.reduce((s, m) => s + udsDia(m), 0) / a.length : 0;
      const extra = cambio ? despues.reduce((s, m) => s + p.meses[m].uds * (precio(m) - p0), 0) : 0;
      const uds = ms.reduce((s, m) => s + p.meses[m].uds, 0);
      return { ...p, ms, p0, p1: p1v, cambio, extra, uds, volAntes: media(antes), volDespues: media(despues), precio };
    }).filter(f => f.uds >= 5).sort((a, b) => b.uds - a.uds);
    const subidos = filas.filter(f => f.cambio);
    const extraTot = subidos.reduce((s, f) => s + f.extra, 0);
    const pondSub = subidos.length ? subidos.reduce((s, f) => s + pc(f.p1 - f.p0, f.p0) * f.uds, 0) / subidos.reduce((s, f) => s + f.uds, 0) : 0;
    const bajanVol = subidos.filter(f => f.volAntes && f.volDespues < f.volAntes * 0.85);
    // Impacto de las subidas apuntadas a mano: unidades vendidas desde la fecha × diferencia
    const mano = subidasMano.map(s => { const p = P.get(norm(s.producto)); let uds = 0; if (p) Object.entries(p.meses).forEach(([m, x]) => { if (m >= String(s.fecha).slice(0, 7)) uds += x.uds; });
      return { ...s, uds, extra: uds * ((+s.despues - +s.antes) * 100) }; });

    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    let html = `<p class="nota">Precio medio cobrado de cada producto, mes a mes, con lo que hay en la plataforma (Last App desde ${mesesTodos[0] ? esc(mesLargo(mesesTodos[0])) : '—'} y el TPV propio de Tomares desde el 24/11). Las subidas de antes se apuntan abajo y se calcula su impacto con las ventas.</p>
      <div class="pks">${k('pk-hero', 'Productos con subida', subidos.length + mano.length, `${subidos.length} detectadas en las ventas · ${mano.length} apuntadas`)}
      ${k('', 'Subida media', subidos.length ? '+' + p1(pondSub) + ' %' : '—', 'Ponderada por unidades vendidas')}
      ${k('', 'Ingresos extra', eur0(extraTot + mano.reduce((s, m) => s + m.extra, 0)), 'Lo que han aportado las subidas con las unidades vendidas desde entonces (con IVA)')}
      ${k(bajanVol.length ? 'an-ojo' : '', 'Han perdido ventas', bajanVol.length, bajanVol.length ? 'Productos que venden un 15 % menos al día tras subir' : 'Ninguna subida ha frenado las ventas')}</div>`;
    html += `<div class="panel"><div class="panel-cab"><h2>Precio medio por mes</h2><span class="nota">Con IVA · <span class="tag verde">▲</span> subida detectada</span></div><div class="tabla-wrap"><table class="tabla rt-precios">
      <thead><tr><th>Producto</th>${mesesTodos.map(m => `<th class="num">${esc(MESES[+m.slice(5, 7) - 1].slice(0, 3))}</th>`).join('')}<th class="num">Cambio</th><th class="num">Uds./día antes → después</th><th class="num">Extra</th></tr></thead><tbody>
      ${filas.slice(0, 60).map(f => `<tr${f.cambio ? ' class="rt-subido"' : ''}><td><b>${esc(f.nombre)}</b>${ids().length > 1 ? `<small>${[...f.locales].map(nombreLocal).map(esc).join(', ')}</small>` : ''}</td>
        ${mesesTodos.map(m => f.meses[m] ? `<td class="num${m === f.cambio ? ' rt-cambio' : ''}">${euros(Math.round(f.precio(m)))}</td>` : '<td class="num nota">—</td>').join('')}
        <td class="num">${f.p1 !== f.p0 ? `<span class="tag ${f.p1 > f.p0 ? 'verde' : 'gris'}">${f.p1 > f.p0 ? '▲' : '▼'} ${p1(Math.abs(pc(f.p1 - f.p0, f.p0)))} %</span>` : '='}</td>
        <td class="num">${f.cambio ? `${p1(f.volAntes)} → <b class="${f.volDespues < f.volAntes * 0.85 ? 'txt-mal' : 'txt-bien'}">${p1(f.volDespues)}</b>` : p1(f.uds / Math.max(1, f.ms.reduce((s, m) => s + diasMes(m), 0)))}</td>
        <td class="num">${f.cambio ? '+' + eur0(f.extra) : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="nota">Los precios medios pueden variar un poco por descuentos o invitaciones; sólo se marca subida si el precio medio sube al menos un 2 % y 0,20 €.</p></div>`;
    // Subidas apuntadas
    html += `<div class="panel"><div class="panel-cab"><h2>Subidas apuntadas</h2><span class="nota">Para las de antes de octubre o las que quieras seguir</span></div>
      <form class="fila-form rt-subida" id="rt-subida">
        ${ids().length > 1 ? `<select name="local">${ids().map(id => `<option value="${esc(id)}">${esc(nombreLocal(id))}</option>`).join('')}</select>` : ''}
        <input name="producto" placeholder="Producto (como sale en la carta)" required list="rt-prods"><datalist id="rt-prods">${filas.map(f => `<option value="${esc(f.nombre)}">`).join('')}</datalist>
        <input name="fecha" type="date" required aria-label="Fecha de la subida"><input name="antes" type="number" step="0.05" min="0" placeholder="Antes €" required><input name="despues" type="number" step="0.05" min="0" placeholder="Después €" required>
        <input name="nota" placeholder="Motivo (proveedor, IPC…)"><button class="b b-ok" type="submit">Apuntar</button></form>
      ${mano.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Producto</th><th>Fecha</th><th class="num">Antes</th><th class="num">Después</th><th class="num">Subida</th><th class="num">Uds. desde entonces</th><th class="num">Ha aportado</th><th></th></tr></thead><tbody>
        ${mano.sort((a, b) => String(b.fecha).localeCompare(a.fecha)).map(s => `<tr><td><b>${esc(s.producto)}</b>${s.nota ? `<small>${esc(s.nota)}</small>` : ''}${ids().length > 1 ? `<small>${esc(nombreLocal(s.local))}</small>` : ''}</td><td>${new Date(s.fecha + 'T12:00').toLocaleDateString('es-ES')}</td>
          <td class="num">${euros(Math.round(s.antes * 100))}</td><td class="num">${euros(Math.round(s.despues * 100))}</td><td class="num"><span class="tag verde">+${p1(pc(s.despues - s.antes, s.antes))} %</span></td>
          <td class="num">${s.uds || '<span class="nota">sin datos</span>'}</td><td class="num">${s.uds ? '+' + eur0(s.extra) : '—'}</td><td><button class="b b-mini b-mal" type="button" data-rtborra="${esc(s.id)}">Quitar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="nota">Todavía no hay subidas apuntadas.</p>'}</div>`;
    // Recomendaciones de precio
    const top = filas.slice(0, 12); const sinSubir = top.filter(f => !f.cambio);
    const rec = [];
    if (bajanVol.length) rec.push(['mal', 'Subidas que han frenado ventas', `${bajanVol.slice(0, 4).map(f => esc(f.nombre)).join(', ')} venden menos desde que subieron. Antes de bajar el precio, comprueba que no coincide con un mes flojo; si persiste, compénsalo con un combo o súbelo menos en sala que en delivery.`]);
    if (subidos.length && !bajanVol.length) rec.push(['bien', 'Las subidas se han aguantado', `Ningún producto subido ha perdido más de un 15 % de ventas al día: los clientes lo han asumido. Buena señal para revisar precios cada 6–12 meses en vez de esperar a subidas grandes.`]);
    if (sinSubir.length) rec.push(['idea', 'Candidatos a revisar precio', `Tus más vendidos sin subida en el periodo: ${sinSubir.slice(0, 5).map(f => `${esc(f.nombre)} (${euros(Math.round(f.p1))})`).join(', ')}. Los productos estrella aguantan mejor una subida de 0,30–0,50 €; cada 0,30 € en estos ${sinSubir.slice(0, 5).length} serían unos ${eur0(sinSubir.slice(0, 5).reduce((s, f) => s + f.uds / Math.max(1, f.ms.reduce((a, m) => a + diasMes(m), 0)) * 30, 0) * 30)} más al mes.`]);
    rec.push(['idea', 'Cómo subir precios sin que se note', 'Mejor varias subidas pequeñas (3–5 %) que una grande; termina en ,50 o ,90; sube primero lo que más se vende y menos se compara (salsas, extras, bebidas propias) y deja de reclamo uno o dos productos de entrada. En delivery, la carta puede ir un 15–20 % por encima de sala para absorber la comisión.']);
    rec.push(['idea', 'Comunícalo bien', 'Si cambias gramaje o ingrediente al subir, dilo en la carta («ahora con más…»). Revisa reseñas las 2 semanas siguientes: si aparece «caro», refuerza el valor (ración, foto, combo) antes de tocar el precio.']);
    html += `<div class="panel"><h2>Recomendaciones de precio</h2><div class="rt-recos">${rec.map(([n, t, d]) => `<div class="rt-reco ${n}"><b>${t}</b><p>${d}</p></div>`).join('')}</div></div>`;
    $('#rt-cuerpo').innerHTML = html;
  }
  document.addEventListener('submit', async e => {
    const fm = e.target.closest && e.target.closest('#rt-subida'); if (!fm) return; e.preventDefault();
    const fd = Object.fromEntries(new FormData(fm).entries()); const local = fd.local || LOCAL;
    try { const r = await api.guardarDoc({ local, tipo: 'nota', titulo: 'Subida de precio: ' + fd.producto, datos: { clase: 'subida_precio', producto: fd.producto, fecha: fd.fecha, antes: +fd.antes, despues: +fd.despues, nota: fd.nota || '' } });
      (DOCS[local] = DOCS[local] || { subidas: [] }).subidas.push(r); await precios(); } catch (ex) { alert(mensajeError(ex)); }
  });
  document.addEventListener('click', async e => {
    const vc = e.target.closest && e.target.closest('[data-rtcanal],[data-rtfijos]');
    if (vc && vc.closest('[data-sec="rentabilidad"]')) { if (vc.dataset.rtcanal) VCANAL = vc.dataset.rtcanal; else FIJOS_CANAL = !FIJOS_CANAL;
      const box = document.querySelector('.rt-canales'); if (box) box.outerHTML = panelCanales(); return; }
    const iv = e.target.closest && e.target.closest('[data-rtinv],[data-rtinvver]');
    if (iv && iv.closest('[data-sec="rentabilidad"]')) { e.preventDefault();
      if (iv.dataset.rtinv) { INV.anios = +iv.dataset.rtinv; pintaCuenta(); }
      const d = document.querySelector('.rt-inv'); if (d) { if (iv.hasAttribute('data-rtinvver')) d.querySelector('details').open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
    const t = e.target.closest && e.target.closest('[data-rttab]');
    if (t && t.closest('[data-sec="rentabilidad"]')) { e.preventDefault(); tab = t.dataset.rttab; cargar(); return; }
    const b = e.target.closest && e.target.closest('[data-rtborra]'); if (!b) return;
    if (!confirm('¿Quitar esta subida apuntada?')) return;
    try { await api.borrarDoc(b.dataset.rtborra); Object.values(DOCS).forEach(d => { if (d && d.subidas) d.subidas = d.subidas.filter(x => x.id !== b.dataset.rtborra); }); await precios(); } catch (ex) { alert(mensajeError(ex)); }
  });
  document.addEventListener('change', e => { if (!e.target.matches || !e.target.matches('[data-rtinvdup]')) return; INV.sinDup = e.target.checked; pintaCuenta();
    const d = document.querySelector('.rt-inv'); if (d) d.scrollIntoView({ block: 'start' }); });
  document.addEventListener('input', e => { const r = e.target.closest && e.target.closest('[data-rtsim]'); if (!r) return; SIM[r.dataset.rtsim] = +r.value; simula(); });
  $('#rt-mes').onchange = e => { if (e.target.value) { mes = e.target.value; cargar(); } };

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.rentabilidad = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
