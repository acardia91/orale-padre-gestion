/* ÓRALE PADRE · admin · Marketing
   La zona para decidir qué promocionar, cuándo y cómo, con los datos propios:
   · Qué hacer ahora: días flojos (últimas 8 semanas por canal), próximas fechas y campañas activas.
   · Promociones: histórico de promos y anuncios de Uber/Glovo, promos del TPV y cómo plantear las nuevas.
   · Productos: ingeniería de menú (popularidad × margen), complementos y extras, qué promocionar.
   · Creador de menús: combina productos de la carta, calcula coste, margen y precio sugerido; se guardan.
   · Ideas y campañas: biblioteca de tácticas de calle, local, delivery, redes, oficinas y saludable. */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pc = (a, b) => b ? a * 100 / b : 0;
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES') + ' €';
  const f = d => d.toLocaleDateString('sv-SE');
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').split('·')[0].replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(burro|burrito) /, '');
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  let LOCAL, LOCALES = [], tab = 'ahora', CARTAS = {}, COSTES = {}, MENUS = null, BORR = { nombre: '', tipo: 'mediodia', items: [], precio: null, id: null }, cartaSel = null;
  const ids = () => LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');

  async function cartas() {
    await Promise.all(ids().map(async id => { if (CARTAS[id]) return; const [c, cs] = await Promise.all([api.carta(id).catch(() => ({ categorias: [], productos: [] })), api.costes(id).catch(() => ({}))]); CARTAS[id] = c; COSTES[id] = cs; }));
  }
  // Producto de la carta por nombre (cualquiera de los locales vistos), con su categoría y coste
  function fichaPorNombre() {
    const m = new Map();
    ids().forEach(id => { const c = CARTAS[id]; if (!c) return; const cat = {}; (c.categorias || []).forEach(k => (k.productos || []).forEach(pid => { if (!cat[pid]) cat[pid] = k; }));
      (c.productos || []).forEach(p => { const k = norm(p.nombre); if (!k || m.has(k)) return; const co = (COSTES[id] || {})[p.id]; m.set(k, { id: p.id, nombre: p.nombre, precio: p.precio, coste: co && co.coste != null ? co.coste : null, cat: cat[p.id] ? cat[p.id].nombre : '', catClave: cat[p.id] ? cat[p.id].clave : '' }); }); });
    return m;
  }
  const buscaFicha = (m, nombre) => { const k = norm(nombre); if (m.has(k)) return m.get(k); for (const [n, v] of m) if (n.length > 5 && (k.startsWith(n + ' ') || n.startsWith(k + ' ') || k.includes(n))) return v; return null; };

  async function cargar() {
    $('#mk-error').hidden = true;
    document.querySelectorAll('[data-mktab]').forEach(b => b.classList.toggle('activa', b.dataset.mktab === tab));
    $('#mk-cuerpo').classList.add('cargando');
    try {
      await cartas();
      if (tab === 'ahora') await ahora();
      else if (tab === 'promos') await promos();
      else if (tab === 'productos') await productos();
      else if (tab === 'menus') await menus();
      else ideas();
    } catch (ex) { console.error(ex); $('#mk-error').textContent = mensajeError(ex); $('#mk-error').hidden = false; }
    $('#mk-cuerpo').classList.remove('cargando');
  }

  /* ══════════ Qué hacer ahora ══════════ */
  async function serie8() {
    const fin = new Date(); fin.setDate(fin.getDate() - 1); const ini = new Date(fin); ini.setDate(ini.getDate() - 55);
    return window.OP.serieDiaria(ids(), f(ini), f(fin));
  }
  function porDiaSemana(S) {
    const W = Array.from({ length: 7 }, () => ({ n: 0, total: 0, local: 0, uber: 0, glovo: 0, ped: 0 }));
    Object.entries(S).forEach(([d, o]) => { const w = new Date(d + 'T12:00').getDay(); const t = o.local.eur + o.uber.eur + o.glovo.eur; if (!t) return;
      const x = W[w]; x.n++; x.total += t; x.local += o.local.eur; x.uber += o.uber.eur; x.glovo += o.glovo.eur; x.ped += o.local.n + o.uber.n + o.glovo.n; });
    W.forEach(x => { if (x.n) ['total', 'local', 'uber', 'glovo', 'ped'].forEach(k => x[k] /= x.n); });
    const media = W.filter(x => x.n).reduce((s, x) => s + x.total, 0) / Math.max(1, W.filter(x => x.n).length);
    return { W, media };
  }
  const PROXIMAS = [   // [mes(1-12), día, nombre, idea]
    [1, 6, 'Reyes', 'Rosca no, pero sí «Roscón Padre»: postre especial o churros con chocolate; bandejas para comidas familiares.'],
    [1, 15, 'Cuesta de enero', 'Menú mediodía cerrado y promo «enero ligero» (bowls). Días flojos: 2x1 en tacos lunes a miércoles.'],
    [2, 8, 'Super Bowl', 'Bandejas de nachos y alitas para ver el partido en casa: combo grupo en Uber/Glovo y web.'],
    [2, 14, 'San Valentín', '«Menú Amorcito» para 2 con postre; en delivery, combo pareja con bebida.'],
    [3, 19, 'Día del Padre', '¡Es vuestro día! «Invita Órale Padre»: el padre come gratis/postre gratis en mesa de 4; campaña en redes con fotos de padres.'],
    [3, 31, 'Día Nacional del Taco (México)', 'Taco a 1 € con consumición o 3x2 todo el día; contenido de cómo se hace la tortilla.'],
    [3, 21, 'Semana Santa', 'Horarios especiales y recogida rápida: mucha gente en la calle y poca cocina en casa.'],
    [4, 13, 'Feria de Abril', 'Bandejas para llevar a la caseta, horario de noche y delivery a Los Remedios/Tablada.'],
    [5, 5, 'Cinco de Mayo', 'Fiesta mexicana: margaritas/micheladas, música, sorteo en redes.'],
    [5, 15, 'Exámenes y fin de curso', 'Promos para estudiantes con carné (menú cerrado) y pedidos de grupo.'],
    [6, 20, 'Verano', 'Terraza y bebidas frías; delivery por la noche (golpe de calor = más pedidos).'],
    [9, 7, 'Vuelta a la oficina', 'Campaña oficinas: menú mediodía, pedidos de equipo, tarjeta fidelidad.'],
    [9, 16, 'Independencia de México', 'Semana mexicana: plato especial, decoración y «Grito» en redes.'],
    [10, 31, 'Halloween', 'Burrito «del muerto» / postre temático, disfraces = descuento.'],
    [11, 1, 'Día de Muertos', 'Altar en el local, pan de muerto o postre especial, contenido cultural en redes.'],
    [11, 27, 'Black Friday', 'No descuentes la carta: regala un extra o tarjeta regalo con bonus (paga 25 € y llévate 30 €).'],
    [12, 5, 'Cenas de empresa', 'Menús de grupo cerrados y catering para oficinas; reserva con señal.'],
    [12, 24, 'Nochebuena y Navidad', 'Bandejas para llevar del 22 al 24; tarjetas regalo como regalo de última hora.'],
    [12, 31, 'Nochevieja', 'Bandejas de nachos y tacos para la previa; horario de cierre anunciado con tiempo.'],
  ];
  // Burrito normal en delivery en Sevilla. Tijuana: carta de Glovo leída el 22/12/2026. El resto: precio que enseñaba el buscador ese día, sin poder abrir la carta.
  const ZONA = [['El Frijolito (Uber), hasta', 850, 0], ['Pinche Burrito (Glovo)', 895, 0], ['Burrito Mix (Glovo)', 895, 0], ['Tijuana (Glovo)', 995, 1], ['Takool (Uber)', 1290, 0]];
  function panelAhora(D, W, media) {
    const C = window.OP.claves, H = C.hallazgos(D), orden = [1, 2, 3, 4, 5, 6, 0], obj = media * 0.8, flo = orden.filter(w => W[w].n && W[w].total < obj), hueco = flo.reduce((s, w) => s + obj - W[w].total, 0) * 30 / 7;
    const M = C.mapa(D, 'n'), hora = (a, b) => { const T = {}; Object.entries(M).forEach(([k, v]) => { const h = +k.split('|')[1]; if (h >= a && h < b) T[h] = (T[h] || 0) + v; }); const x = Object.entries(T).sort((p, q) => q[1] - p[1])[0]; return x ? +x[0] : null; }, com = hora(12, 17), cen = hora(19, 25), hh = h => `${h % 24} h`;
    const nv = D.peds.filter(p => p.nuevo != null), qn = C.pc(nv.filter(p => p.nuevo).length, nv.length), j = C.joya(D), hoy = new Date();
    const mio = C.mediana(D.peds.filter(p => p.canal !== 'local').flatMap(p => p.items).filter(i => /^burr/i.test(i.n) && i.u > 0 && i.e > 0).map(i => i.e / i.u)), Z = [...ZONA.map(([n, v, ok]) => ({ n, v, ok })), ...(mio ? [{ n: 'Órale Padre', v: mio, yo: 1 }] : [])].sort((a, b) => a.v - b.v), lo = Math.min(...Z.map(z => z.v)) - 60, hi = Math.max(...Z.map(z => z.v)) + 60;
    const tar = (ico, t, big, h3, p, extra = '') => `<article class="cv-t"><header><span aria-hidden="true">${window.OP.ico(ico)}</span><em>${t}</em></header><div class="cv-t-num">${big}</div><h3>${h3}</h3><p>${p}</p>${extra}</article>`;
    return `<div class="cv-cab"><div><h2>Tu marketing en un minuto</h2><p class="nota">${C.pie(D)}</p></div></div><div class="cv-ts">
      ${flo.length ? tar('reloj', 'Hueco por llenar', eur0(hueco), 'al mes en los días flojos', `Es lo que entraría si ${flo.length > 1 ? 'los ' + new Intl.ListFormat('es').format(flo.map(C.plural)) + ' llegaran' : 'el ' + DIAS[flo[0]] + ' llegara'} sólo al 80 % de un día medio. Ahí va el presupuesto.`) : tar('bien', 'Hueco por llenar', '0 €', 'No hay días muy flojos', 'Todos llegan al 80 % de la media. Mejor subir ticket que llenar huecos.')}
      ${com != null || cen != null ? tar('web', 'Cuándo publicar', [com, cen].filter(x => x != null).map(x => hh(x - 1)).join(' y '), 'una hora antes de tus picos', `Se pide sobre todo ${[com != null ? 'a las ' + hh(com) : '', cen != null ? 'a las ' + hh(cen) : ''].filter(Boolean).join(' y ')}. Publica antes, cuando la gente aún está decidiendo. Es criterio nuestro: pruébalo dos semanas.`) : ''}
      ${nv.length >= 25 ? tar('persona', 'Captar o fidelizar', Math.round(qn) + ' %', 'son clientes nuevos en Uber', qn > 50 ? 'Captar ya funciona. El próximo euro, a que repitan.' : 'Repiten bien. El próximo euro, a que os conozcan.', `<div class="cv-t-viz">${C.V.partes([{ n: 'Nuevos', v: qn, c: 'var(--burdeos)' }, { n: 'Repiten', v: 100 - qn, c: 'var(--burdeos-s)' }])}</div>`) : ''}
      ${j ? tar('joya', 'Producto para empujar', euros(Math.round(j.margen)), esc(j.nombre || j.n) + ' por unidad', `Deja más que la mayoría de «${esc(j.cat)}» y sólo se pidió ${C.num(j.u)} veces. El protagonista de la próxima foto.`) : ''}</div>
      <div class="cv-fila mk-fila"><div class="panel"><h2>Tu precio frente a la zona</h2><p class="nota">Burrito en delivery, en euros</p><div class="mk-zona">${Z.map(z => `<div class="${z.yo ? 'yo' : ''}"><span>${esc(z.n)}</span><i><u style="left:${C.pc(z.v - lo, hi - lo)}%"></u></i><b>${euros(Math.round(z.v))}</b></div>`).join('')}</div>
        <p class="nota">${mio ? `Vuestro precio típico sale de lo cobrado en Uber y Glovo. ${mio > C.mediana(ZONA.map(z => z[1])) ? 'Estáis por encima de la mitad de la zona: que la foto y la descripción cuenten por qué (gramos, carne hecha en casa, tortilla).' : 'Estáis en la parte baja de la zona: hay sitio para subir algo.'} ` : ''}Competencia vista el 22/12/2026; sólo la de Tijuana se comprobó en su carta. Míralo antes de decidir.</p></div>
      <div class="panel"><h2>Cuándo tienen hambre</h2><p class="nota">Pedidos por hora, media de 28 días</p>${C.V.calor(M, 'n')}</div></div>
      ${C.tiras(H.filter(x => !['pico', 'nuevos'].includes(x.id)), 'marketing')}${C.consejos(C.deSec(C.decisiones(D), 'marketing', 3), 'Campañas con un estudio detrás')}`;
  }
  async function ahora() {
    const S = await serie8(); const { W, media } = porDiaSemana(S);
    const orden = [1, 2, 3, 4, 5, 6, 0]; const max = Math.max(1, ...W.map(x => x.total));
    const flojos = orden.filter(w => W[w].n).sort((a, b) => W[a].total - W[b].total).slice(0, 2);
    const fuertes = orden.filter(w => W[w].n).sort((a, b) => W[b].total - W[a].total).slice(0, 2);
    const canalFlojo = ch => { const v = orden.filter(w => W[w].n); const m = v.reduce((s, w) => s + W[w][ch], 0) / Math.max(1, v.length); const w = v.sort((a, b) => W[a][ch] - W[b][ch])[0]; return w == null ? null : { w, d: pc(W[w][ch] - m, m) }; };
    let html = `<div class="panel"><div class="panel-cab"><h2>Cómo rinde cada día de la semana</h2><span class="nota">Media de las últimas 8 semanas · con IVA · todos los canales</span></div>
      <div class="mk-semana">${orden.map(w => { const x = W[w]; const d = pc(x.total - media, media); const cls = !x.n ? '' : d <= -20 ? 'flojo' : d >= 15 ? 'fuerte' : '';
        return `<div class="mk-dia ${cls}"><div class="mk-barra"><span style="height:${pc(x.total, max)}%">${['local', 'uber', 'glovo'].map(c => x[c] ? `<i class="mk-${c}" style="flex:${x[c]}"></i>` : '').reverse().join('')}</span></div>
          <b>${DIAS[w].slice(0, 3)}</b><small>${x.n ? eur0(x.total) : '—'}</small>${x.n ? `<em class="ev-d ${d > 0.5 ? 'sube' : d < -0.5 ? 'baja' : 'igual'}">${d >= 0 ? '+' : '−'}${p1(Math.abs(d))} %</em>` : ''}</div>`; }).join('')}</div>
      <div class="ev-ley"><span><i style="background:var(--local)"></i>Local</span><span><i style="background:var(--uber)"></i>Uber</span><span><i style="background:var(--glovo)"></i>Glovo</span></div></div>`;
    const recs = [];
    if (flojos.length) recs.push(['mal', `${flojos.map(w => DIAS[w]).join(' y ')}: tus días más flojos`, `Venden un ${p1(-pc(W[flojos[0]].total - media, media))} % menos que la media${flojos[1] != null ? ` (${DIAS[flojos[1]]}: ${p1(-pc(W[flojos[1]].total - media, media))} %)` : ''}. Es ahí donde una promo trae clientes nuevos sin canibalizar los días buenos: 3x2 en tacos, «menú amigo» (2 menús + nachos), o envío gratis/2x1 en un producto en Uber y Glovo sólo ese día.`]);
    if (fuertes.length) recs.push(['bien', `${fuertes.map(w => DIAS[w]).join(' y ')}: no descuentes`, 'Son los días que ya se llenan. Ahí lo que toca es subir ticket (combos, extras, bebida grande, postre) y vigilar tiempos de preparación para no perder valoraciones.']);
    ['uber', 'glovo', 'local'].forEach(ch => { const c = canalFlojo(ch); if (c && c.d < -25) recs.push(['idea', `${ch === 'local' ? 'Sala' : ch === 'uber' ? 'Uber Eats' : 'Glovo'} flojea los ${DIAS[c.w]}`, `${p1(-c.d)} % por debajo de su media. ${ch === 'local' ? 'Pizarra en la puerta con el plan del día, menú mediodía y happy hour de bebidas.' : 'Programa una promo sólo ese día en el panel de la plataforma (descuento en artículo o «gasta X y ahorra Y») y sube la visibilidad con un anuncio pequeño de 5–10 €/día.'}`]); });
    // Próximas fechas (60 días)
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const prox = PROXIMAS.map(([m, d, n, i]) => { let x = new Date(hoy.getFullYear(), m - 1, d); if (x < hoy) x = new Date(hoy.getFullYear() + 1, m - 1, d); return { x, n, i }; })
      .filter(p => (p.x - hoy) / 86400000 <= 75).sort((a, b) => a.x - b.x);
    html += `<div class="pn-fila"><div class="panel"><h2>Qué hacer con esto</h2><div class="rt-recos">${recs.map(([n, t, d]) => `<div class="rt-reco ${n}"><b>${esc(t.charAt(0).toUpperCase() + t.slice(1))}</b><p>${d}</p></div>`).join('')}</div></div>
      <div class="panel"><h2>Próximas fechas para preparar</h2>${prox.length ? `<ul class="mk-fechas">${prox.map(p => `<li><span class="mk-fecha"><b>${p.x.getDate()}</b>${MESES[p.x.getMonth()]}</span><div><b>${esc(p.n)}</b><p>${esc(p.i)}</p><small>${Math.round((p.x - hoy) / 86400000)} días · prepara la campaña 2–3 semanas antes</small></div></li>`).join('')}</ul>` : '<p class="nota">Sin fechas clave en las próximas semanas.</p>'}</div></div>`;
    // Campañas activas (promos del TPV y apartados de promo en la carta)
    const act = await campanasActivas();
    html += `<div class="panel"><div class="panel-cab"><h2>Campañas activas ahora</h2><a class="b b-mini" href="#promos">Promos del TPV</a></div>${act.length ? `<div class="mk-camps">${act.map(a => `<div class="mk-camp"><span class="tag ${a.tipo === 'Carta' ? 'oro' : 'azul'}">${esc(a.tipo)}</span><b>${esc(a.nombre)}</b><small>${esc(a.det)}</small></div>`).join('')}</div>` : '<p class="nota">No hay promociones activas ahora mismo.</p>'}</div>`;
    $('#mk-cuerpo').innerHTML = '<div id="mk-claves"></div>' + html;
    if (window.OP.claves) { window.OP.claves.locales(LOCALES); window.OP.claves.pinta($('#mk-claves'), ids(), 28, D => panelAhora(D, W, media)); }
  }
  async function campanasActivas() {
    const out = [];
    await Promise.all(ids().map(async id => {
      const ps = await api.promociones(id).catch(() => []);
      ps.filter(p => p.activa).forEach(p => out.push({ tipo: 'TPV', nombre: `${p.codigo} · ${p.nombre || ''}`, det: `${nombreLocal(id)} · ${p.tipo === 'porcentaje' ? p.valor + ' % en la cuenta' : p.tipo === 'importe' ? euros(p.valor) + ' de descuento' : 'promo de productos'}` }));
      const c = CARTAS[id]; (c && c.categorias || []).filter(k => /promo|mediod|menu|2x1|3x2/i.test(k.clave + ' ' + k.nombre)).forEach(k => out.push({ tipo: 'Carta', nombre: k.nombre, det: `${nombreLocal(id)} · ${(k.productos || []).length} productos${k.dias ? ' · ' + k.dias.map(d => DIAS[d % 7].slice(0, 3)).join(', ') : ''}` }));
    }));
    const vistos = new Set(); return out.filter(a => { const k = a.tipo + a.nombre; if (vistos.has(k) && LOCAL === '*') return false; vistos.add(k); return true; });
  }

  /* ══════════ Promociones ══════════ */
  async function promos() {
    const fin = new Date(); fin.setDate(fin.getDate() - 1); const ini = new Date(2026, 9, 1);
    const rows = (await api.deliveryEntre(f(ini), f(fin)).catch(() => [])).filter(r => ids().includes(r.local));
    // Un día sin volcar promos ni anuncios no es «sin promo»: no se sabe, y no entra en la comparación.
    const sabe = r => r.promociones != null || r.anuncios != null;
    const M = {}; rows.forEach(r => { const k = r.fecha.slice(0, 7) + '|' + r.plataforma; const x = M[k] = M[k] || { mes: r.fecha.slice(0, 7), pl: r.plataforma, ventas: 0, ped: 0, promos: 0, anuncios: 0, diasPromo: 0, pedPromo: 0, dias: 0, pedSin: 0, vSabe: 0 };
      x.ventas += r.ventas || 0; x.ped += r.pedidos || 0; x.promos += r.promociones || 0; x.anuncios += r.anuncios || 0; if (!sabe(r)) return; x.vSabe += r.ventas || 0; x.dias++; if ((r.promociones || 0) + (r.anuncios || 0) > 0) { x.diasPromo++; x.pedPromo += r.pedidos || 0; } else x.pedSin += r.pedidos || 0; });
    const filas = Object.values(M).sort((a, b) => a.mes.localeCompare(b.mes) || a.pl.localeCompare(b.pl));
    // Días con promo frente a días sin promo, mismo local, plataforma y día de la semana
    const G = {}; const conDato = rows.filter(sabe); conDato.forEach(r => { const w = new Date(r.fecha + 'T12:00').getDay(); const k = r.local + '|' + r.plataforma + '|' + w; const g = G[k] = G[k] || { con: [], sin: [] }; ((r.promociones || 0) + (r.anuncios || 0) > 0 ? g.con : g.sin).push(r); });
    let dif = 0, n = 0, gasto = 0, extraPed = 0;
    Object.values(G).forEach(g => { if (!g.con.length || !g.sin.length) return; const m = a => a.reduce((s, r) => s + (r.pedidos || 0), 0) / a.length;
      const mv = a => a.reduce((s, r) => s + (r.ventas || 0), 0) / a.length; dif += (mv(g.con) - mv(g.sin)) * g.con.length; extraPed += (m(g.con) - m(g.sin)) * g.con.length; n += g.con.length; gasto += g.con.reduce((s, r) => s + (r.promociones || 0) + (r.anuncios || 0), 0); });
    const tot = filas.reduce((s, x) => ({ v: s.v + x.vSabe, p: s.p + x.promos + x.anuncios }), { v: 0, p: 0 });
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    let html = `<div class="pks">${k('pk-hero', 'Invertido en promos y anuncios', eur0(tot.p), `${p1(pc(tot.p, tot.v))} % de lo vendido desde octubre en los días con dato (${conDato.length} de ${rows.length})`)}
      ${k('', 'Días con promo', n, 'Local × plataforma × día con descuento o anuncio')}
      ${k(n && dif < gasto ? 'an-ojo' : '', 'Venta extra en días con promo', n ? (dif >= 0 ? '+' : '−') + eur0(Math.abs(dif)) : '—', n ? `Frente al mismo día de la semana sin promo · ${extraPed >= 0 ? '+' : ''}${Math.round(extraPed)} pedidos` : 'Sin días comparables')}
      ${k('', 'Retorno', n && gasto ? p1(dif / gasto) + ' €' : '—', 'Venta extra por cada € de promo (bueno: más de 3 €)')}</div>`;
    html += `<div class="panel"><div class="panel-cab"><h2>Histórico de promociones en delivery</h2><span class="nota">Lo que descuentan Uber y Glovo a vuestro cargo y lo que se paga en anuncios</span></div><div class="tabla-wrap"><table class="tabla">
      <thead><tr><th>Mes</th><th>Plataforma</th><th class="num">Ventas</th><th class="num">Pedidos</th><th class="num">Promos</th><th class="num">Anuncios</th><th class="num">% sobre ventas</th><th class="num">Días con promo</th><th class="num">Pedidos/día con promo</th><th class="num">sin promo</th></tr></thead><tbody>
      ${filas.map(x => `<tr><td><b>${MESES[+x.mes.slice(5, 7) - 1]} ${x.mes.slice(2, 4)}</b></td><td><span class="tag ${x.pl}">${x.pl === 'uber' ? 'Uber Eats' : 'Glovo'}</span></td><td class="num">${eur0(x.ventas)}</td><td class="num">${x.ped}</td><td class="num">${x.promos ? eur0(x.promos) : '—'}</td><td class="num">${x.anuncios ? eur0(x.anuncios) : '—'}</td>
        <td class="num">${x.promos + x.anuncios ? p1(pc(x.promos + x.anuncios, x.vSabe)) + ' %' : '—'}</td><td class="num">${x.diasPromo}/${x.dias}</td><td class="num">${x.diasPromo ? p1(x.pedPromo / x.diasPromo) : '—'}</td><td class="num">${x.dias - x.diasPromo ? p1(x.pedSin / (x.dias - x.diasPromo)) : '—'}</td></tr>`).join('') || '<tr><td colspan="10" class="nota">Sin datos de delivery.</td></tr>'}</tbody></table></div>
      <p class="nota">Las promos de Uber vienen ya descontadas en lo que os queda; las de Glovo se facturan aparte. Los porcentajes y las comparaciones sólo usan los días en que el agente ha leído promos o anuncios.</p></div>`;
    // Cómo plantear promos por tipo de cliente
    html += `<div class="panel"><h2>Qué promo para cada cliente</h2><div class="mk-tipos">
      ${tipoCli('Nuevo', 'azul', 'Que te prueben', ['Uber y Glovo: promo «sólo clientes nuevos» (20–30 % hasta X €); la paga la plataforma a medias en muchas campañas, pregunta a tu gestor de cuenta.', 'Pon tu producto estrella como reclamo, no el más barato: la primera impresión decide si repiten.', 'En la bolsa: tarjeta con QR a la web para el 2.º pedido directo (sin comisión).'])}
      ${tipoCli('Recurrente', 'verde', 'Que suban ticket', ['No les descuentes lo que ya compran: dales algo que no piden (postre o bebida gratis a partir de 25 €).', 'Combos «para compartir» y extras (guacamole, queso extra) sugeridos en la ficha del producto.', 'Programa de sellos en sala: 10 burritos = 1 gratis (coste real ≈ 3 % de lo que traen).'])}
      ${tipoCli('Inactivo', 'oro', 'Que vuelvan', ['Uber: campaña «clientes que no han pedido en 30 días» con 15–20 %; Glovo: cupón de reactivación.', 'Novedad de carta como excusa para volver («nuevo taco de la semana»).', 'Recordatorio en redes los días flojos: «lunes de tacos» fijo cada semana crea hábito.'])}
    </div></div>`;
    html += `<div class="panel"><h2>Reglas para que una promo sea rentable</h2><div class="rt-recos">
      ${[['idea', 'Calcula antes el margen', 'Con un food cost del 30 % y comisión del 30 %, un 2x1 en delivery pierde dinero en la segunda unidad. En delivery funcionan mejor «gasta 25 € y ahorra 5 €», envío gratis o un extra regalado (coste 0,50–1 €).'],
        ['idea', 'Días flojos y franjas muertas', 'Promo sólo donde hay hueco (lunes–miércoles, 16–20 h). En días fuertes la promo sólo regala margen a quien ya iba a venir.'],
        ['idea', 'Una cada vez, con fecha de fin', 'Si hay 3 promos a la vez no sabrás cuál funciona. 2–4 semanas, mide pedidos por día frente a la misma semana sin promo (la tabla de arriba lo hace) y decide.'],
        ['idea', 'El objetivo de una promo', 'Captar (clientes nuevos), subir ticket (combos) o llenar huecos (días flojos). Si no tiene uno de los tres, sobra.']]
        .map(([n, t, d]) => `<div class="rt-reco ${n}"><b>${t}</b><p>${d}</p></div>`).join('')}</div></div>`;
    $('#mk-cuerpo').innerHTML = html;
  }
  const tipoCli = (t, c, sub, l) => `<div class="mk-tipo"><span class="tag ${c}">${t}</span><b>${sub}</b><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`;

  /* ══════════ Productos: ingeniería de menú ══════════ */
  async function ventasProductos() {
    const h = new Date(); h.setHours(0, 0, 0, 0); const d = new Date(h); d.setDate(d.getDate() - 56);
    const P = new Map(); const ficha = fichaPorNombre();
    const pon = (nombre, uds, imp, canal) => { if (!uds || !imp || /^(a nombre|varios|descuento|propina)/i.test(nombre)) return; const fi = buscaFicha(ficha, nombre); const k = fi ? 'id:' + fi.id : norm(nombre); if (!k) return;
      const p = P.get(k) || { nombre: fi ? fi.nombre : nombre, uds: 0, imp: 0, ficha: fi, canales: {} }; p.uds += uds; p.imp += imp; p.canales[canal] = (p.canales[canal] || 0) + uds; P.set(k, p); };
    await Promise.all(ids().map(async id => {
      const pr = await api.productosImportados(id, d.toISOString(), h.toISOString()).catch(() => []);
      pr.forEach(r => { const a = new Date(r.desde + 'T00:00'), b = new Date(r.hasta + 'T00:00'); const tot = Math.max(1, (b - a) / 86400000); const sol = Math.max(0, (Math.min(b, h) - Math.max(a, d)) / 86400000); const fr = sol / tot; if (fr > 0) pon(r.producto, r.unidades * fr, r.importe * fr, 'sala'); });
      (await api.ticketsEntre(id, d.toISOString(), h.toISOString()).catch(() => [])).forEach(t => (t.lineas || []).forEach(l => pon(l.nombre, +l.cantidad, +l.unitario * +l.cantidad, 'sala')));
    }));
    (await api.deliveryEntre(f(d), f(new Date(h.getTime() - 86400000))).catch(() => [])).filter(r => ids().includes(r.local)).forEach(r => ((r.detalle && r.detalle.productos) || []).forEach(x => pon(x.nombre || x.producto, +(x.uds || x.unidades || 0), Math.round((+x.ventas_eur || 0) * 100), r.plataforma)));
    return [...P.values()];
  }
  async function productos() {
    const L = await ventasProductos();
    const comida = L.filter(p => !/bebida|refresco|cerveza|agua/i.test((p.ficha && p.ficha.cat) || '') );
    const con = comida.filter(p => p.ficha && p.ficha.coste != null && p.uds >= 3).map(p => { const precio = p.imp / p.uds; return { ...p, precio, margen: precio / 1.1 - p.ficha.coste, fc: pc(p.ficha.coste, precio / 1.1) }; });
    const totU = con.reduce((s, p) => s + p.uds, 0);
    const umbralPop = con.length ? totU / con.length * 0.7 : 0;
    const umbralMg = totU ? con.reduce((s, p) => s + p.margen * p.uds, 0) / totU : 0;
    con.forEach(p => { const pop = p.uds >= umbralPop, mg = p.margen >= umbralMg; p.cuad = pop && mg ? 'estrella' : pop ? 'caballo' : mg ? 'puzzle' : 'perro'; });
    const Q = { estrella: ['Estrellas', 'Se venden mucho y dejan mucho. Mantenlos visibles, con foto, y no los descuentes: son los que pagan el local.', 'verde'],
      caballo: ['Caballos de batalla', 'Se venden mucho pero dejan menos. Súbelos 0,30–0,50 €, ajusta gramaje o acompáñalos en combos con algo de mucho margen (nachos, bebida).', 'oro'],
      puzzle: ['Joyas escondidas', 'Dejan mucho margen pero se venden poco: son los que hay que promocionar (foto, «recomendado», posición alta en la carta y en Uber/Glovo, sugerencia del camarero).', 'azul'],
      perro: ['A revisar', 'Se venden poco y dejan poco. Rediséñalos, súbelos o quítalos: ocupan carta, stock y atención.', 'rojo'] };
    // Gráfico de dispersión
    const W = 720, H = 340, pl = 56, pb = 40, pt = 12, pr = 16;
    const maxU = Math.max(1, ...con.map(p => p.uds)) * 1.08, maxM = Math.max(100, ...con.map(p => p.margen)) * 1.1, minM = Math.min(0, ...con.map(p => p.margen));
    const X = u => pl + (W - pl - pr) * u / maxU, Y = m => pt + (H - pt - pb) * (1 - (m - minM) / (maxM - minM));
    const color = { estrella: 'var(--nopal)', caballo: 'var(--oro)', puzzle: 'var(--azul)', perro: 'var(--mal)' };
    const top = new Set(con.slice().sort((a, b) => b.uds - a.uds).slice(0, 8).concat(con.filter(p => p.cuad === 'puzzle').sort((a, b) => b.margen - a.margen).slice(0, 3)));
    let svg = `<svg class="ev-svg mk-mapa" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de productos: unidades frente a margen">
      <rect x="${X(umbralPop)}" y="${pt}" width="${W - pr - X(umbralPop)}" height="${Y(umbralMg) - pt}" class="mk-q-estrella"/><rect x="${pl}" y="${pt}" width="${X(umbralPop) - pl}" height="${Y(umbralMg) - pt}" class="mk-q-puzzle"/>
      <rect x="${X(umbralPop)}" y="${Y(umbralMg)}" width="${W - pr - X(umbralPop)}" height="${H - pb - Y(umbralMg)}" class="mk-q-caballo"/><rect x="${pl}" y="${Y(umbralMg)}" width="${X(umbralPop) - pl}" height="${H - pb - Y(umbralMg)}" class="mk-q-perro"/>
      <line x1="${X(umbralPop)}" x2="${X(umbralPop)}" y1="${pt}" y2="${H - pb}" class="ev-cruz"/><line x1="${pl}" x2="${W - pr}" y1="${Y(umbralMg)}" y2="${Y(umbralMg)}" class="ev-cruz"/>
      <text x="${W - pr - 6}" y="${pt + 14}" text-anchor="end" class="mk-qt">ESTRELLAS</text><text x="${pl + 6}" y="${pt + 14}" class="mk-qt">JOYAS ESCONDIDAS</text><text x="${W - pr - 6}" y="${H - pb - 8}" text-anchor="end" class="mk-qt">CABALLOS</text><text x="${pl + 6}" y="${H - pb - 8}" class="mk-qt">A REVISAR</text>
      <text x="${(W + pl) / 2}" y="${H - 8}" text-anchor="middle" class="ev-eje">Unidades vendidas (8 semanas) →</text><text x="14" y="${(H - pb) / 2}" transform="rotate(-90 14 ${(H - pb) / 2})" text-anchor="middle" class="ev-eje">Margen por unidad sin IVA →</text>
      ${[0, .5, 1].map(t => { const m = minM + (maxM - minM) * t; return `<text x="${pl - 6}" y="${Y(m) + 4}" text-anchor="end" class="ev-eje">${euros(Math.round(m))}</text>`; }).join('')}
      ${con.map(p => `<circle cx="${X(p.uds)}" cy="${Y(p.margen)}" r="${top.has(p) ? 6 : 4.5}" style="fill:${color[p.cuad]}" class="mk-pt"><title>${esc(p.nombre)}: ${Math.round(p.uds)} uds · margen ${euros(Math.round(p.margen))} · food cost ${p1(p.fc)} %</title></circle>`).join('')}
      ${(() => { const puestas = []; return [...top].sort((a, b) => b.uds - a.uds).map(p => { const x = X(p.uds) + 8, y = Y(p.margen) + 4; if (puestas.some(q => Math.abs(q[1] - y) < 13 && Math.abs(q[0] - x) < 130)) return ''; puestas.push([x, y]);
        const ancho = x > W - 150; return `<text x="${ancho ? x - 16 : x}" y="${y}" ${ancho ? 'text-anchor="end"' : ''} class="mk-lab">${esc(p.nombre.replace(/[^\p{L}\p{N} .,'-]/gu, '').trim().slice(0, 22))}</text>`; }).join(''); })()}</svg>`;
    let html = `<div class="panel"><div class="panel-cab"><h2>Mapa de la carta: qué vender y qué promocionar</h2><span class="nota">Últimas 8 semanas · sala, Uber y Glovo · sólo productos con escandallo</span></div>
      ${con.length ? svg : '<p class="nota">Faltan escandallos o ventas con detalle de productos para dibujar el mapa.</p>'}
      <div class="mk-quads">${Object.entries(Q).map(([q, [t, d, c]]) => { const l = con.filter(p => p.cuad === q).sort((a, b) => b.uds - a.uds);
        return `<div class="mk-quad"><span class="tag ${c}">${t} · ${l.length}</span><p>${d}</p><ul>${l.slice(0, 6).map(p => `<li><b>${esc(p.nombre)}</b><span>${Math.round(p.uds)} uds · ${euros(Math.round(p.margen))}/ud · FC ${p1(p.fc)} %</span></li>`).join('')}</ul></div>`; }).join('')}</div></div>`;
    // Complementos y extras
    const cats = {}; L.forEach(p => { const c = (p.ficha && p.ficha.cat) || 'Sin categoría'; const x = cats[c] = cats[c] || { uds: 0, imp: 0 }; x.uds += p.uds; x.imp += p.imp; });
    const totImp = Object.values(cats).reduce((s, x) => s + x.imp, 0);
    const principales = ['Burritos', 'Tacos', 'Bowls', 'Quesadillas', 'Combos', 'Menú mediodía'].reduce((s, c) => s + ((cats[c] || {}).uds || 0), 0);
    const beb = (cats['Bebidas'] || {}).uds || 0, pos = (cats['Postres'] || {}).uds || 0, bot = (cats['Botanas'] || {}).uds || 0;
    html += `<div class="pn-fila"><div class="panel"><h2>Peso de cada familia</h2><div class="mk-cats">${Object.entries(cats).sort((a, b) => b[1].imp - a[1].imp).map(([c, x]) => `<div><span>${esc(c)}</span><i><u style="width:${pc(x.imp, totImp)}%"></u></i><b>${p1(pc(x.imp, totImp))} %</b></div>`).join('')}</div></div>
      <div class="panel"><h2>Complementos y extras</h2><div class="mk-attach">
        ${[['Bebida', beb, 70], ['Botana (nachos, entrantes)', bot, 25], ['Postre', pos, 15]].map(([n, u, obj]) => { const r = pc(u, principales); return `<div><b>${n}</b><span class="mk-anillo" style="--p:${Math.min(100, r)}"><em>${principales ? Math.round(r) + ' %' : '—'}</em></span><small>por cada plato principal · objetivo ${obj} %</small></div>`; }).join('')}</div>
        <p class="nota">${principales && pc(beb, principales) < 60 ? `<b>La bebida es la palanca más fácil:</b> cada 10 puntos más de platos con bebida son unas ${Math.round(principales * 0.1 / 8)} bebidas más a la semana con un margen del 75–85 %. Pregunta siempre «¿y de beber?», combo con bebida por +2 € y nevera visible.` : 'Buen nivel de bebida. Prueba con postres en la ficha del producto («¿lo acompañas con churros?») y extras de 1 € (guacamole, queso, salsa especial), que en delivery se añaden con un clic.'}</p></div></div>`;
    const sinEsc = comida.filter(p => !(p.ficha && p.ficha.coste != null) && p.uds >= 5).sort((a, b) => b.uds - a.uds);
    if (sinEsc.length) html += `<p class="aviso aviso-suave">Sin escandallo (no salen en el mapa): ${sinEsc.slice(0, 8).map(p => esc(p.nombre)).join(', ')}${sinEsc.length > 8 ? '…' : ''}. Ponles coste en <a href="#escandallos">Escandallos</a> para saber si conviene promocionarlos.</p>`;
    $('#mk-cuerpo').innerHTML = html;
  }

  /* ══════════ Creador de menús ══════════ */
  const PLANTILLAS = {
    mediodia: ['Menú mediodía', 'Principal + bebida (+ postre o café). Para oficinas de lunes a viernes; precio cerrado entre 11 y 14 €.', 12],
    oficina: ['Pack oficina (x4)', '4 principales variados + 2 botanas + 4 bebidas. Para pedidos de equipo y catering ligero.', 10],
    healthy: ['Menú ligero', 'Bowl + agua o refresco zero + fruta/postre ligero. Para el público que busca «sano».', 10],
    pareja: ['Menú para dos', '2 principales + 1 botana para compartir + 2 bebidas (+ postre). Ideal fin de semana y San Valentín.', 12],
    delivery: ['Combo delivery', 'Principal + botana + bebida a precio redondo. En delivery mejor sin mucho descuento: sube ticket y compensa comisión.', 5],
    infantil: ['Menú peque', 'Quesadilla o tacos suaves + bebida + postre. Hace que vengan familias.', 10],
  };
  async function menus() {
    if (!MENUS) { MENUS = []; await Promise.all(ids().map(async id => { const ds = await api.docs(id, 'menu').catch(() => []); MENUS.push(...ds); })); }
    if (!cartaSel || !ids().includes(cartaSel)) cartaSel = ids()[0];
    const c = CARTAS[cartaSel] || { categorias: [], productos: [] }; const cs = COSTES[cartaSel] || {};
    const prod = new Map((c.productos || []).map(p => [p.id, p]));
    const html = `<div class="mk-menus">
      <div class="panel mk-carta"><div class="panel-cab"><h2>Carta</h2>${ids().length > 1 ? `<select id="mk-carta-local">${ids().map(id => `<option value="${esc(id)}"${id === cartaSel ? ' selected' : ''}>${esc(nombreLocal(id))}</option>`).join('')}</select>` : ''}</div>
        <input type="search" id="mk-buscar" placeholder="Buscar producto…">
        <div class="mk-lista">${(c.categorias || []).filter(k => !/promo/i.test(k.clave)).map(k => `<details${['burritos', 'bebidas'].includes(k.clave) ? ' open' : ''}><summary>${esc(k.nombre)} <small>${(k.productos || []).length}</small></summary>
          ${(k.productos || []).map(pid => prod.get(pid)).filter(Boolean).map(p => { const co = cs[p.id]; return `<button type="button" class="mk-add" data-mkadd="${esc(p.id)}" data-n="${esc(norm(p.nombre))}"><span>${esc(p.nombre)}</span><small>${euros(p.precio)}${co ? ` · coste ${euros(co.coste)}` : ''}</small><b>+</b></button>`; }).join('')}</details>`).join('')}</div></div>
      <div class="panel mk-comp"><div class="panel-cab"><h2>${BORR.id ? 'Editando menú' : 'Nuevo menú'}</h2><div class="cab-acc"><select id="mk-tipo">${Object.entries(PLANTILLAS).map(([k, [n]]) => `<option value="${k}"${BORR.tipo === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><button class="b b-mini" type="button" id="mk-sugerir">Sugerir</button></div></div>
        <p class="nota">${esc(PLANTILLAS[BORR.tipo][1])}</p>
        <label class="mk-nombre">Nombre del menú<input id="mk-nombre" value="${esc(BORR.nombre)}" placeholder="${esc(PLANTILLAS[BORR.tipo][0])}"></label>
        <div id="mk-items"></div>
        <div id="mk-calc"></div>
        <div class="cab-acc"><button class="b b-ok" type="button" id="mk-guardar">Guardar menú</button><button class="b" type="button" id="mk-limpiar">Vaciar</button></div></div>
    </div>
    <div class="panel"><h2>Menús guardados</h2>${MENUS.length ? `<div class="mk-guardados">${MENUS.map(m => { const d = m.datos || {}; return `<div class="mk-g"><b>${esc(m.titulo)}</b><small>${esc(nombreLocal(m.local))} · ${esc((PLANTILLAS[d.tipo] || [''])[0])}</small>
      <span>${(d.items || []).map(i => `${i.cant > 1 ? i.cant + '× ' : ''}${esc(i.nombre)}`).join(' + ')}</span><em>${euros(d.precio || 0)} · margen ${d.margen != null ? p1(d.margen) + ' %' : '—'}</em>
      <div><button class="b b-mini" type="button" data-mkedit="${esc(m.id)}">Abrir</button><button class="b b-mini b-mal" type="button" data-mkborra="${esc(m.id)}">Borrar</button></div></div>`; }).join('')}</div>` : '<p class="nota">Aún no hay menús guardados.</p>'}
      <p class="nota">Un menú guardado aquí es una propuesta: para venderlo, créalo como producto en <a href="#carta">Carta y productos</a> (sala y web) y en el panel de Uber/Glovo.</p></div>`;
    $('#mk-cuerpo').innerHTML = html; pintaMenu();
  }
  function pintaMenu() {
    const c = CARTAS[cartaSel] || { productos: [] }; const cs = COSTES[cartaSel] || {}; const prod = new Map((c.productos || []).map(p => [p.id, p]));
    const items = BORR.items.map(i => ({ ...i, p: prod.get(i.id) })).filter(i => i.p);
    $('#mk-items').innerHTML = items.length ? `<ul class="mk-items">${items.map((i, n) => `<li><span>${esc(i.p.nombre)}</span><span class="mk-cant"><button type="button" data-mkcant="${n}" data-d="-1">−</button><b>${i.cant}</b><button type="button" data-mkcant="${n}" data-d="1">+</button></span><small>${euros(i.p.precio * i.cant)}</small></li>`).join('')}</ul>`
      : '<p class="nota mk-vacio">Añade productos desde la carta o pulsa «Sugerir».</p>';
    const suma = items.reduce((s, i) => s + i.p.precio * i.cant, 0);
    const faltan = items.filter(i => !cs[i.id]);
    const coste = items.reduce((s, i) => s + ((cs[i.id] || {}).coste || Math.round(i.p.precio / 1.1 * 0.3)) * i.cant, 0);
    const desc = PLANTILLAS[BORR.tipo][2];
    const sugerido = suma ? Math.max(Math.round(coste * 1.1 / 0.32 / 50) * 50 - 5, Math.round(suma * (1 - desc / 100) / 50) * 50 - 5) : 0;   // precio redondo (x,45/x,95) sin bajar del 32 % de food cost
    const precio = BORR.precio != null ? BORR.precio : sugerido;
    const mg = precio ? pc(precio / 1.1 - coste, precio / 1.1) : 0, fc = precio ? pc(coste, precio / 1.1) : 0;
    const neto = precio * (1 - 0.30) / 1.1 - coste - 50;   // en delivery: comisión 30 % y 0,50 € de envase
    $('#mk-calc').innerHTML = items.length ? `<div class="mk-calc">
      <div><small>Por separado</small><b>${euros(suma)}</b></div>
      <label><small>Precio del menú</small><span class="rt-eur"><input type="number" step="0.05" min="0" id="mk-precio" value="${(precio / 100).toFixed(2)}"><i>€</i></span><em>sugerido ${euros(sugerido)}</em></label>
      <div><small>Ahorro para el cliente</small><b>${suma ? p1(pc(suma - precio, suma)) + ' %' : '—'}</b><span>${euros(Math.max(0, suma - precio))}</span></div>
      <div><small>Coste</small><b>${euros(coste)}</b><span class="${fc > 33 ? 'txt-mal' : 'txt-bien'}">food cost ${p1(fc)} %</span></div>
      <div><small>Margen en sala</small><b class="${mg >= 65 ? 'txt-bien' : mg >= 60 ? 'txt-ojo' : 'txt-mal'}">${p1(mg)} %</b><span>${euros(Math.round(precio / 1.1 - coste))} por menú</span></div>
      <div><small>Si se vende en delivery</small><b class="${neto > 0 ? 'txt-bien' : 'txt-mal'}">${euros(Math.round(neto))}</b><span>te queda tras comisión 30 % y envase</span></div></div>
      ${faltan.length ? `<p class="nota">Sin escandallo (coste estimado al 30 %): ${faltan.map(i => esc(i.p.nombre)).join(', ')}.</p>` : ''}
      <p class="nota">${fc > 33 ? 'El menú queda con mucho coste: cambia un componente por otro de más margen (bebida, nachos) o sube el precio.' : mg >= 65 ? 'Buen equilibrio: el cliente ahorra y el margen se mantiene.' : 'Margen justo: vale para captar en días flojos, no como menú fijo.'} ${neto <= 0 ? '<b>En delivery perdería dinero a este precio</b>: súbelo allí un 15–20 %.' : ''}</p>` : '';
    BORR._calc = { precio, margen: mg, coste, suma };
  }
  function sugerir() {
    const c = CARTAS[cartaSel] || { categorias: [], productos: [] }; const cs = COSTES[cartaSel] || {}; const prod = new Map((c.productos || []).map(p => [p.id, p]));
    const cat = clave => ((c.categorias || []).find(k => k.clave === clave) || { productos: [] }).productos.map(id => prod.get(id)).filter(p => p && !p.agotado);
    const mejor = (lista, n = 1) => lista.map(p => ({ p, m: cs[p.id] ? p.precio / 1.1 - cs[p.id].coste : p.precio / 1.1 * 0.7 })).sort((a, b) => b.m - a.m).slice(0, n).map(x => x.p);
    const barata = (lista) => lista.slice().sort((a, b) => a.precio - b.precio)[0];
    const plan = { mediodia: [[mejor(cat('burritos'))[0], 1], [barata(cat('bebidas')), 1]], oficina: [...mejor(cat('burritos'), 2).map(p => [p, 2]), [mejor(cat('botanas'))[0], 2], [barata(cat('bebidas')), 4]],
      healthy: [[mejor(cat('nudes'))[0], 1], [barata(cat('bebidas')), 1]], pareja: [...mejor(cat('burritos'), 2).map(p => [p, 1]), [mejor(cat('botanas'))[0], 1], [barata(cat('bebidas')), 2]],
      delivery: [[mejor(cat('burritos'))[0], 1], [mejor(cat('botanas'))[0], 1], [barata(cat('bebidas')), 1]], infantil: [[barata(cat('quesadillas')) || barata(cat('tacos')), 1], [barata(cat('bebidas')), 1], [barata(cat('postres')), 1]] }[BORR.tipo];
    BORR.items = plan.filter(([p]) => p).map(([p, cant]) => ({ id: p.id, cant })); BORR.precio = null; if (!BORR.nombre) BORR.nombre = PLANTILLAS[BORR.tipo][0];
    $('#mk-nombre').value = BORR.nombre; pintaMenu();
  }
  document.addEventListener('click', async e => {
    const t = e.target.closest && e.target.closest('[data-mktab]'); if (t) { tab = t.dataset.mktab; cargar(); return; }
    if (!e.target.closest || !e.target.closest('[data-sec="marketing"]')) return;
    const add = e.target.closest('[data-mkadd]'); if (add) { const i = BORR.items.find(x => x.id === add.dataset.mkadd); if (i) i.cant++; else BORR.items.push({ id: add.dataset.mkadd, cant: 1 }); BORR.precio = null; pintaMenu(); return; }
    const cn = e.target.closest('[data-mkcant]'); if (cn) { const i = BORR.items[+cn.dataset.mkcant]; i.cant += +cn.dataset.d; if (i.cant <= 0) BORR.items.splice(+cn.dataset.mkcant, 1); BORR.precio = null; pintaMenu(); return; }
    if (e.target.closest('#mk-sugerir')) { sugerir(); return; }
    if (e.target.closest('#mk-limpiar')) { BORR = { nombre: '', tipo: BORR.tipo, items: [], precio: null, id: null }; menus(); return; }
    if (e.target.closest('#mk-guardar')) {
      if (!BORR.items.length) { alert('Añade algún producto al menú.'); return; }
      const c = CARTAS[cartaSel]; const prod = new Map((c.productos || []).map(p => [p.id, p]));
      const datos = { tipo: BORR.tipo, items: BORR.items.map(i => ({ id: i.id, cant: i.cant, nombre: (prod.get(i.id) || {}).nombre })), precio: BORR._calc.precio, margen: Math.round(BORR._calc.margen * 10) / 10, coste: BORR._calc.coste, suma: BORR._calc.suma };
      try { const r = await api.guardarDoc({ id: BORR.id, local: cartaSel, tipo: 'menu', titulo: BORR.nombre || PLANTILLAS[BORR.tipo][0], datos });
        MENUS = MENUS.filter(m => m.id !== r.id); MENUS.unshift(r); BORR = { nombre: '', tipo: BORR.tipo, items: [], precio: null, id: null }; menus(); } catch (ex) { alert(mensajeError(ex)); }
      return; }
    const ed = e.target.closest('[data-mkedit]'); if (ed) { const m = MENUS.find(x => x.id === ed.dataset.mkedit); if (!m) return; cartaSel = m.local; BORR = { id: m.id, nombre: m.titulo, tipo: m.datos.tipo || 'mediodia', items: (m.datos.items || []).map(i => ({ id: i.id, cant: i.cant })), precio: m.datos.precio }; menus(); window.scrollTo(0, 0); return; }
    const bo = e.target.closest('[data-mkborra]'); if (bo) { if (!confirm('¿Borrar este menú guardado?')) return; try { await api.borrarDoc(bo.dataset.mkborra); MENUS = MENUS.filter(m => m.id !== bo.dataset.mkborra); menus(); } catch (ex) { alert(mensajeError(ex)); } return; }
    const fi = e.target.closest('[data-mkfiltro]'); if (fi) { document.querySelectorAll('[data-mkfiltro]').forEach(b => b.classList.toggle('activa', b === fi)); document.querySelectorAll('.mk-idea').forEach(c => { c.hidden = fi.dataset.mkfiltro && c.dataset.g !== fi.dataset.mkfiltro; }); }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'mk-nombre') BORR.nombre = e.target.value;
    if (e.target.id === 'mk-precio') { BORR.precio = Math.round(+e.target.value * 100); const v = e.target.value; pintaMenu(); const el = $('#mk-precio'); if (el) { el.value = v; el.focus(); } }
    if (e.target.id === 'mk-buscar') { const q = norm(e.target.value); document.querySelectorAll('.mk-add').forEach(b => { b.hidden = q && !b.dataset.n.includes(q); }); if (q) document.querySelectorAll('.mk-lista details').forEach(d => d.open = true); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'mk-tipo') { BORR.tipo = e.target.value; BORR.nombre = ''; menus(); }
    if (e.target.id === 'mk-carta-local') { cartaSel = e.target.value; BORR.items = []; menus(); }
  });

  /* ══════════ Ideas y campañas ══════════ */
  const IDEAS = [
    ['delivery', 'Precio de delivery 15–20 % sobre sala', 'Es práctica normal y Uber/Glovo lo permiten. Compensa la comisión sin tocar la carta de sala. Redondea a ,50/,90.'],
    ['delivery', 'Fotos que venden', 'En Uber y Glovo la foto es el escaparate: plano cenital, luz natural, el burrito abierto mostrando el relleno. Productos con foto venden hasta el doble.'],
    ['delivery', 'Combos con bebida en la cabecera', 'La primera sección de la carta en la app es la que más se ve: pon combos (principal + nachos + bebida) ahí; sube ticket medio 3–5 €.'],
    ['delivery', '«Gasta 25 € y ahorra 5 €»', 'Mejor que un % de descuento: empuja a añadir un producto más y protege el margen. Úsalo los días flojos.'],
    ['delivery', 'Cuida la valoración y el tiempo', 'Por debajo de 4,5 en Uber o con tiempos de preparación altos, el algoritmo os baja en la lista. Revisa cada semana Delivery → errores y cancelaciones.'],
    ['delivery', 'Tarjeta en la bolsa', 'Tarjeta con QR a la web de recogida y un descuento para el primer pedido directo: cada cliente que pasa a la web ahorra el 30 % de comisión.'],
    ['calle', 'Ruta de oficinas', 'Lista de oficinas, coworkings, concesionarios y centros de salud a 10 min a pie. Visita con una bandeja de degustación y flyers del menú mediodía con QR y código de descuento propio por empresa.'],
    ['calle', 'Universidades y academias', 'Menú estudiante con carné a precio cerrado y en horario flojo (16–19 h). Busca delegaciones de alumnos y residencias.'],
    ['calle', 'Buzoneo con cupón medible', 'Si se hace, siempre con cupón y código (p. ej. BUZON5) para medir cuántos vuelven. 1.000 flyers bien repartidos suelen dar 5–15 pedidos.'],
    ['calle', 'Alianzas con vecinos', 'Gimnasios, barberías, tiendas: descuento cruzado («enseña el ticket del gimnasio»). Coste cero y clientes de la zona.'],
    ['local', 'Pizarra en la puerta', 'Mensaje que cambia cada día (taco de la semana, promo del día, frase con gracia mexicana). Es el anuncio más barato y se comparte en stories.'],
    ['local', 'Menú mediodía fijo', 'Precio cerrado y visible, rápido (servido en < 10 min). Es lo que trae a las oficinas cada día y llena las horas flojas de la semana.'],
    ['local', 'Sugerencia en caja', '«¿Le pongo nachos para compartir?» / «¿y de beber?». Si 3 de cada 10 dicen que sí, el ticket medio sube 1–2 € sin coste.'],
    ['local', 'Tarjeta de sellos', '10 sellos = 1 burrito gratis. Coste real bajo (≈ 3 %) y crea hábito. Mejor aún si va en la web con el teléfono.'],
    ['local', 'Happy hour de bebidas', 'De 17 a 20 h, cerveza o michelada + nachos a precio cerrado. Rellena la tarde, que suele ser la franja más vacía.'],
    ['redes', 'Qué publicar (y cuánto)', '3–4 publicaciones a la semana: 1 producto (vídeo en la plancha), 1 equipo/persona, 1 cliente o reseña, 1 promo o novedad. Reels cortos de 7–15 s con sonido de plancha funcionan muy bien.'],
    ['redes', 'Contenido de cliente', 'Repostea stories de clientes (pídeles que os etiqueten a cambio de un extra). La gente cree más a otros clientes que a la marca.'],
    ['redes', 'El nombre ayuda: Órale Padre', 'Juega con «padre» (Día del Padre, «está padre», «el padre de los burritos»). Una identidad con humor mexicano se recuerda y se comparte.'],
    ['redes', 'Google también es una red', 'Fotos nuevas cada mes en Google, responder todas las reseñas en 48 h y publicar las promos como «novedades». Es lo que mira quien busca «mexicano cerca».'],
    ['oficinas', 'Pedido de equipo', 'Formulario sencillo (web o WhatsApp) para pedidos de 6+ personas con entrega a una hora fija y factura a la empresa. Ticket medio alto y repetición semanal.'],
    ['oficinas', 'Bandejas para reuniones', 'Bandejas de tacos y nachos para 8–10 personas con precio cerrado por persona. Ofrece prueba gratis a la persona que organiza (recepción, RR. HH.).'],
    ['oficinas', 'Bono comida empresa', 'Bono de 10 menús con un pequeño descuento pagado por adelantado: asegura caja y fideliza.'],
    ['saludable', 'Bowls como opción «ligera»', 'Destaca los bowls con etiqueta (alto en proteína, sin gluten si la tortilla es de maíz, vegetariano). Muchas búsquedas en apps son «healthy» o «poke».'],
    ['saludable', 'Alérgenos y opciones', 'Mostrar claramente sin gluten / vegano / vegetariano en la carta y en Uber/Glovo abre un público que filtra por eso.'],
    ['saludable', 'Bebidas sin azúcar y agua', 'Tener agua, refrescos zero y algo natural (agua de jamaica, limonada) completa el menú ligero y mejora el margen.'],
    ['catering', 'Catering como canal propio', 'Bodas, cumpleaños y empresas: un evento de 50 personas equivale a un buen día de local. Sección Catering para presupuestar y seguir cada evento.'],
  ];
  const GRUPOS = { delivery: 'Delivery', calle: 'En la calle', local: 'En el local', redes: 'Redes y Google', oficinas: 'Oficinas y empresas', saludable: 'Saludable', catering: 'Catering' };
  function ideas() {
    $('#mk-cuerpo').innerHTML = `<div class="pestanas rc-filtros mk-filtros"><button type="button" data-mkfiltro="" class="activa">Todas</button>${Object.entries(GRUPOS).map(([k, n]) => `<button type="button" data-mkfiltro="${k}">${n}</button>`).join('')}</div>
      <div class="mk-ideas">${IDEAS.map(([g, t, d]) => `<div class="mk-idea" data-g="${g}"><span class="tag ${({ delivery: 'uber', calle: 'oro', local: 'rojo', redes: 'azul', oficinas: 'gris', saludable: 'verde', catering: 'oro' })[g]}">${GRUPOS[g]}</span><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>`;
  }

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.marketing = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
