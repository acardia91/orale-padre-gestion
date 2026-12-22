/* ÓRALE PADRE · admin · Análisis (ventas, gasto en producto y margen por meses y días)
   Une los tres orígenes: TPV propio (coste real por línea), Last App (coste según los productos importados
   del periodo) y Uber/Glovo (coste según los productos que trae el agente). Lo que no tiene coste real se
   estima con el % de Delivery → Ajustes y se enseña aparte, para saber cuánto fiarse del número. */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
  const p1 = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const pc = (a, b) => b ? a * 100 / b : 0;
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES') + ' €';
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const CANALES = [['local', 'Local (sala y web)'], ['uber', 'Uber Eats'], ['glovo', 'Glovo']];

  let LOCAL, LOCALES = [], vista = 'meses', mes = iso(new Date()).slice(0, 7), PCT = 30, COM = { uber: 30, glovo: 30 }, costePorNombre = null, B = [], tabla = false;

  async function cargaCostes(ids) {
    if (costePorNombre) return; const m = new Map();
    // Siempre en el mismo orden de locales: antes mandaba el que respondía primero y el coste bailaba.
    const L = await Promise.all(ids.map(id => Promise.all([api.carta(id), api.costes(id)]).catch(() => [{}, {}])));
    L.forEach(([carta, cs]) => (carta.productos || []).forEach(p => { const c = cs[p.id]; if (c && c.coste != null && !m.has(norm(p.nombre))) m.set(norm(p.nombre), c.coste); }));
    costePorNombre = m;
  }
  const costeDe = nombre => { const k = norm(nombre).replace(/^(burro|burrito) /, ''); if (!k) return null;
    for (const [n, c] of costePorNombre) { const m = n.replace(/^(burro|burrito) /, ''); if (m === k) return c; }
    for (const [n, c] of costePorNombre) { const m = n.replace(/^(burro|burrito) /, ''); if (m.length > 5 && (k.includes(m) || m.includes(k))) return c; } return null; };

  function rango() {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    if (vista === 'meses') { const d = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1); const h = new Date(hoy); h.setDate(h.getDate() + 1); return [d, h]; }
    const [y, m] = mes.split('-').map(Number); return [new Date(y, m - 1, 1), new Date(y, m, 1)];
  }

  async function cargar() {
    $('#an-error').hidden = true;
    document.querySelectorAll('[data-anvista]').forEach(b => b.classList.toggle('b-ok', b.dataset.anvista === vista));
    $('#an-mes').hidden = vista !== 'dias'; $('#an-mes').value = mes;
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    const [d, h] = rango(); const hIncl = new Date(h.getTime() - 86400000);
    costePorNombre = null; $('#an-cuerpo').classList.add('an-cargando');
    try {
      const aj = await api.ajustesDelivery().catch(() => ({}));
      if (aj && +aj.coste_pct_sin_detalle > 0) PCT = +aj.coste_pct_sin_detalle;
      ['uber', 'glovo'].forEach(p => { if (aj && aj[p] && +aj[p].comision_pct > 0) COM[p] = +aj[p].comision_pct; });
      await cargaCostes(LOCALES.length ? LOCALES.map(l => l.id) : ids);
      const [porLocal, deliv] = await Promise.all([
        Promise.all(ids.map(async id => ({ id, dias: await api.analisisDiario(id, iso(d), iso(h)),
          prods: api.productosImportados ? await api.productosImportados(id, d.toISOString(), h.toISOString()).catch(() => []) : [] }))),
        api.deliveryEntre(iso(d), iso(hIncl)),
      ]);
      B = calcula(porLocal, deliv.filter(r => ids.includes(r.local)), d, h);
    } catch (ex) { console.error(ex); $('#an-error').textContent = mensajeError(ex); $('#an-error').hidden = false; B = []; }
    $('#an-cuerpo').classList.remove('an-cargando');
    pinta();
  }

  function calcula(porLocal, deliv, d, h) {
    const cubos = new Map();
    const clave = f => vista === 'meses' ? f.slice(0, 7) : f;
    // Todos los cubos del periodo, aunque no haya ventas (un día a cero también es información).
    if (vista === 'meses') for (let x = new Date(d); x < h; x.setMonth(x.getMonth() + 1)) cubos.set(iso(x).slice(0, 7), null);
    else for (let x = new Date(d); x < h; x.setDate(x.getDate() + 1)) cubos.set(iso(x), null);
    const cubo = f => { const k = clave(f); let c = cubos.get(k); if (!c) { c = { k, local: 0, uber: 0, glovo: 0, real: 0, est: 0, costeLocal: 0, costeUber: 0, costeGlovo: 0, comUber: 0, comGlovo: 0, tickets: 0, pedidos: 0 }; cubos.set(k, c); } return c; };
    porLocal.forEach(({ dias, prods }) => {
      // Last App: % de coste de cada tramo importado, según sus productos.
      const tramos = {}; (prods || []).forEach(p => { const k = p.desde + '|' + p.hasta; const t = tramos[k] = tramos[k] || { desde: p.desde, hasta: p.hasta, real: 0, baseCon: 0, base: 0 };
        const c = costeDe(p.producto); t.base += p.importe / 1.1; if (c != null) { t.real += c * p.unidades; t.baseCon += p.importe / 1.1; } });
      const tramoDe = f => Object.values(tramos).filter(t => t.desde <= f && t.hasta > f && t.base > 0).sort((a, b) => (new Date(a.hasta) - new Date(a.desde)) - (new Date(b.hasta) - new Date(b.desde)))[0];
      (dias || []).forEach(r => { const c = cubo(r.fecha);
        const estT = r.venta_sin / 1.1 * PCT / 100;
        const baseLA = r.la_total / 1.1; const t = tramoDe(r.fecha); let realLA = 0, estLA = baseLA * PCT / 100;
        if (t) { const cub = t.baseCon / t.base; realLA = baseLA * cub * (t.baseCon ? t.real / t.baseCon : 0); estLA = baseLA * (1 - cub) * PCT / 100; }
        c.local += r.tpv_base + baseLA; c.real += r.coste_real + realLA; c.est += estT + estLA; c.costeLocal += r.coste_real + estT + realLA + estLA; c.tickets += r.tpv_n + r.la_n; });
    });
    deliv.forEach(r => { const c = cubo(r.fecha); const base = r.ventas / 1.1; let real = 0, cubierto = 0;
      const ps = r.detalle && Array.isArray(r.detalle.productos) ? r.detalle.productos : [];
      ps.forEach(p => { const co = costeDe(p.nombre); if (co != null && p.uds) { real += co * p.uds; cubierto += p.ventas_eur != null ? p.ventas_eur * 100 / 1.1 : 0; } });
      const est = Math.max(0, base - cubierto) * PCT / 100;
      const com = r.neto != null ? Math.max(0, r.ventas - r.neto) / 1.1 : base * COM[r.plataforma] / 100;
      c[r.plataforma] += base; c.real += real; c.est += est; c.pedidos += r.pedidos || 0;
      if (r.plataforma === 'uber') { c.costeUber += real + est; c.comUber += com; } else { c.costeGlovo += real + est; c.comGlovo += com; } });
    return [...cubos.entries()].map(([k, c]) => c || { k, local: 0, uber: 0, glovo: 0, real: 0, est: 0, costeLocal: 0, costeUber: 0, costeGlovo: 0, comUber: 0, comGlovo: 0, tickets: 0, pedidos: 0 })
      .map(c => ({ ...c, ventas: c.local + c.uber + c.glovo, coste: c.real + c.est }));
  }

  const etq = k => vista === 'meses' ? `${MESES[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}` : String(+k.slice(8, 10));
  const may = t => t.charAt(0).toUpperCase() + t.slice(1);
  const etqLarga = k => may(k.length === 7 ? new Date(k + '-15').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
    : new Date(k + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
  const escala = max => { if (max <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };

  function pinta() {
    const T = B.reduce((s, c) => { ['ventas', 'local', 'uber', 'glovo', 'real', 'est', 'coste', 'costeLocal', 'costeUber', 'costeGlovo', 'comUber', 'comGlovo', 'tickets', 'pedidos'].forEach(f => s[f] = (s[f] || 0) + c[f]); return s; }, {});
    const hay = T.ventas > 0;
    const fc = pc(T.coste, T.ventas), fiab = pc(T.real, T.coste), com = (T.comUber || 0) + (T.comGlovo || 0);
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const niv = !hay ? '' : fc <= 30 ? 'bien' : fc <= 33 ? 'ojo' : 'mal';
    $('#an-kpis').innerHTML =
      k('pk-hero', 'Ventas sin IVA', eur0(T.ventas || 0), `${T.tickets || 0} tickets en local · ${T.pedidos || 0} pedidos de delivery`) +
      k('pk-coste ' + niv, 'Gasto en producto', eur0(T.coste || 0), hay ? `<em>${p1(fc)} %</em> de la venta sin IVA · objetivo 30 % o menos` : 'Sin ventas en el periodo') +
      k('', 'Margen tras producto', eur0((T.ventas || 0) - (T.coste || 0)), hay ? `${p1(100 - fc)} % de la venta` : '') +
      k('', 'Comisiones de delivery', eur0(com), (T.uber + T.glovo) > 0 ? `${p1(pc(com, T.uber + T.glovo))} % de lo vendido en Uber y Glovo` : 'Sin delivery en el periodo') +
      k('', 'Te queda', eur0((T.ventas || 0) - (T.coste || 0) - com), hay ? `${p1(pc(T.ventas - T.coste - com, T.ventas))} % tras producto y comisiones (antes de personal y alquiler)` : '') +
      k(hay && fiab < 60 ? 'an-ojo' : '', 'Fiabilidad del coste', hay ? Math.round(fiab) + ' %' : '—', hay ? `${eur0(T.real)} con coste real · ${eur0(T.est)} estimado al ${PCT} %` : '');

    // ── Gráficas ──
    const maxV = escala(Math.max(...B.map(c => c.ventas), 1));
    const maxF = Math.max(40, Math.ceil(Math.max(...B.map(c => pc(c.coste, c.ventas)), 0) / 10) * 10);
    const hoyK = vista === 'meses' ? iso(new Date()).slice(0, 7) : iso(new Date());
    const ejes = (max, fmt) => [1, .5, 0].map(f => `<i style="bottom:${f * 100}%"><u>${fmt(max * f)}</u></i>`).join('');
    const cada = B.length > 16 ? 2 : 1;
    $('#an-ventas').innerHTML = `<div class="an-plot">${ejes(maxV, v => v >= 100000 ? p1(v / 100000) + ' k€' : Math.round(v / 100) + ' €')}
      <div class="an-cols">${B.map((c, i) => `<button type="button" class="an-col${c.k === hoyK ? ' hoy' : ''}" data-ank="${c.k}" aria-label="${esc(etqLarga(c.k))}: ${eur0(c.ventas)}">
        <span class="an-pila" style="height:${pc(c.ventas, maxV)}%">${CANALES.map(([id]) => c[id] > 0 ? `<i class="an-${id}" style="flex:${c[id]}"></i>` : '').reverse().join('')}</span>
        <em>${i % cada === 0 ? etq(c.k) : ''}</em></button>`).join('')}</div></div>`;
    $('#an-fc').innerHTML = `<div class="an-plot an-plot-fc">${ejes(maxF, v => Math.round(v) + ' %')}<i class="an-ref" style="bottom:${pc(30, maxF)}%"><u>objetivo 30 %</u></i>
      <div class="an-cols">${B.map((c, i) => { const f = pc(c.coste, c.ventas); const r = pc(c.real, c.ventas);
        return `<button type="button" class="an-col${c.k === hoyK ? ' hoy' : ''}" data-ank="${c.k}" aria-label="${esc(etqLarga(c.k))}: ${c.ventas ? p1(f) + ' %' : 'sin ventas'}">
        <span class="an-pila" style="height:${pc(f, maxF)}%">${f > 0 ? `<i class="an-est" style="flex:${Math.max(0, f - r)}"></i><i class="an-real" style="flex:${r}"></i>` : ''}</span>
        <em>${i % cada === 0 ? etq(c.k) : ''}</em></button>`; }).join('')}</div></div>`;
    $('#an-titulo-v').textContent = vista === 'meses' ? 'Ventas sin IVA por mes y canal' : `Ventas sin IVA por día · ${etqLarga(mes)}`;
    $('#an-pista').textContent = vista === 'meses' ? 'Toca un mes para ver sus días.' : 'Pasa el dedo o el ratón por un día para ver el detalle.';

    // ── Por canal ──
    const fila = (n, cls, v, co, cm) => `<tr><td><i class="an-punto ${cls}"></i><b>${n}</b></td><td class="num">${eur0(v)}</td><td class="num">${eur0(co)}<small>${v ? p1(pc(co, v)) + ' %' : ''}</small></td>
      <td class="num">${cm ? eur0(cm) : '—'}<small>${cm && v ? p1(pc(cm, v)) + ' %' : ''}</small></td><td class="num"><b>${eur0(v - co - cm)}</b><small>${v ? p1(pc(v - co - cm, v)) + ' % de su venta' : ''}</small></td></tr>`;
    $('#an-canales').innerHTML = `<thead><tr><th>Canal</th><th class="num">Ventas sin IVA</th><th class="num">Gasto en producto</th><th class="num">Comisiones</th><th class="num">Te queda</th></tr></thead><tbody>
      ${fila('Local (sala y web)', 'an-local', T.local || 0, T.costeLocal || 0, 0)}${fila('Uber Eats', 'an-uber', T.uber || 0, T.costeUber || 0, T.comUber || 0)}${fila('Glovo', 'an-glovo', T.glovo || 0, T.costeGlovo || 0, T.comGlovo || 0)}</tbody>`;

    // ── Tabla ──
    $('#an-tabla-wrap').hidden = !tabla; $('#an-ver-tabla').textContent = tabla ? 'Ocultar tabla' : 'Ver en tabla';
    if (tabla) $('#an-tabla').innerHTML = `<thead><tr><th>${vista === 'meses' ? 'Mes' : 'Día'}</th><th class="num">Ventas sin IVA</th><th class="num">Local</th><th class="num">Uber</th><th class="num">Glovo</th><th class="num">Gasto en producto</th><th class="num">%</th><th class="num">Margen</th><th class="num">Coste real</th></tr></thead><tbody>` +
      B.slice().reverse().map(c => `<tr${vista === 'meses' ? ` data-ank="${c.k}" style="cursor:pointer"` : ''}><td><b>${esc(etqLarga(c.k))}</b></td><td class="num">${eur0(c.ventas)}</td><td class="num">${eur0(c.local)}</td><td class="num">${eur0(c.uber)}</td><td class="num">${eur0(c.glovo)}</td>
        <td class="num">${eur0(c.coste)}</td><td class="num"><small class="${pc(c.coste, c.ventas) > 33 ? 'fc-mal' : 'fc-bien'}" style="display:inline">${c.ventas ? p1(pc(c.coste, c.ventas)) + ' %' : '—'}</small></td><td class="num">${eur0(c.ventas - c.coste)}</td><td class="num">${c.coste ? Math.round(pc(c.real, c.coste)) + ' %' : '—'}</td></tr>`).join('') + '</tbody>';
  }

  /* ── Ayuda al pasar por encima ── */
  const tip = document.createElement('div'); tip.className = 'an-tip'; tip.hidden = true; document.body.appendChild(tip);
  function muestraTip(el) {
    const c = B.find(x => x.k === el.dataset.ank); if (!c) return;
    const l = (cls, n, v) => `<div><i class="an-punto ${cls}"></i>${n}<b>${eur0(v)}</b></div>`;
    tip.innerHTML = `<strong>${esc(etqLarga(c.k))}</strong>${l('an-local', 'Local', c.local)}${l('an-uber', 'Uber Eats', c.uber)}${l('an-glovo', 'Glovo', c.glovo)}
      <div class="an-tip-tot">Ventas sin IVA<b>${eur0(c.ventas)}</b></div><div>Gasto en producto<b>${eur0(c.coste)}${c.ventas ? ' · ' + p1(pc(c.coste, c.ventas)) + ' %' : ''}</b></div>
      <div class="an-tip-nota">${c.coste ? Math.round(pc(c.real, c.coste)) + ' % con coste real' : 'Sin ventas'}</div>`;
    tip.hidden = false; const r = el.getBoundingClientRect(); const w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = Math.max(8, r.top + window.scrollY - tip.offsetHeight - 10) + 'px';
  }
  const sec = () => document.querySelector('[data-sec="analisis"]');
  document.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('.an-col'); if (el && sec().contains(el)) muestraTip(el); });
  document.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('.an-col')) tip.hidden = true; });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.an-col'); if (el) muestraTip(el); });
  document.addEventListener('focusout', () => { tip.hidden = true; });
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-ank]'); if (!el || !sec().contains(el) || vista !== 'meses') return;
    tip.hidden = true; mes = el.dataset.ank; vista = 'dias'; cargar(); });
  document.querySelectorAll('[data-anvista]').forEach(b => b.onclick = () => { vista = b.dataset.anvista; cargar(); });
  $('#an-mes').onchange = e => { if (e.target.value) { mes = e.target.value; cargar(); } };
  $('#an-ver-tabla').onclick = () => { tabla = !tabla; pinta(); };

  // Para el agente de la mañana: OP.volcarLastApp({local, fecha:'AAAA-MM-DD', ventas:[{hora,cuenta,estado,importe_eur,pago}], productos:[{producto,categoria,unidades,importe_eur}]})
  window.OP.volcarLastApp = async d => { const r = await api.guardarLastappDia(d.local, d.fecha, d.ventas || [], d.productos || []); if (LOCAL) cargar(); return r; };

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.analisis = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
