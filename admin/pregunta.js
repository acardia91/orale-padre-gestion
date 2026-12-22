/* ÓRALE PADRE · admin · pregúntale a tu negocio (dentro del buscador, ⌘K)
   Entiende preguntas cortas de ventas y las contesta con los mismos datos que el Panel. No usa ninguna IA ni manda nada fuera:
   busca en la frase QUÉ (ventas, pedidos, ticket medio, producto, hora…), CUÁNDO, DÓNDE (local) y POR DÓNDE (Uber, Glovo, sala).
   entiende(txt) → la pregunta desmenuzada, o null si no lo es (entonces sólo salen secciones). */
(function () {
  'use strict';
  const OP = window.OP, C = OP.claves, { euros } = OP, { esc, eur0, p1, num, DIAS, norm } = C;
  const llano = t => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim() + ' ';
  const f = d => d.toLocaleDateString('sv-SE'), dia = s => new Date(s + 'T12:00'), mas = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const CTX = () => OP.contexto || { local: '*', locales: [] };
  const nomL = id => ((CTX().locales.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');
  const fecha = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => dia(s).toLocaleDateString('es-ES', o);

  function cuando(q) {
    const h = new Date(); h.setHours(12, 0, 0, 0); const ay = mas(h, -1), R = (a, b, t, tipo) => ({ a: f(a), b: f(b), t, tipo }), lun = mas(h, -((h.getDay() + 6) % 7));
    if (/ (anteayer|antes de ayer) /.test(q)) return R(mas(h, -2), mas(h, -2), 'anteayer', 'dia');
    if (/ ayer /.test(q)) return R(ay, ay, 'ayer', 'dia');
    if (/ (hoy|ahora mismo) /.test(q)) return R(h, h, 'hoy', 'dia');
    if (/ semana (pasada|anterior) /.test(q)) return R(mas(lun, -7), mas(lun, -1), 'la semana pasada', 'sem');
    if (/ (esta|la) semana /.test(q)) return R(lun, h, 'esta semana', 'sem');
    if (/ (finde|fin de semana) /.test(q)) { const d = mas(lun, h.getDay() === 0 ? 4 : -3), b = mas(d, 2); return R(d, b, 'el último fin de semana (viernes a domingo)', 'sem'); }
    if (/ mes (pasado|anterior) /.test(q)) { const a = new Date(h.getFullYear(), h.getMonth() - 1, 1, 12); return R(a, new Date(h.getFullYear(), h.getMonth(), 0, 12), 'en ' + MES[a.getMonth()], 'mes'); }
    if (/ (este|el|del) mes /.test(q)) return R(new Date(h.getFullYear(), h.getMonth(), 1, 12), h, 'este mes', 'mes');
    const n = q.match(/ (\d{1,3}) dias /); if (n && +n[1] > 0 && +n[1] <= 120) return R(mas(ay, 1 - n[1]), ay, `en los últimos ${+n[1]} días`, 'n');
    const fd = q.match(new RegExp(` (\\d{1,2}) (?:de )?(${MES.join('|')}) `)), sd = !fd && q.match(/ (?:el |del )?dia (\d{1,2}) /);
    if (fd || sd) { const n = +(fd || sd)[1]; let d = fd ? new Date(h.getFullYear(), MES.indexOf(fd[2]), n, 12) : new Date(h.getFullYear(), h.getMonth(), n, 12); if (d > h) d = fd ? new Date(h.getFullYear() - 1, MES.indexOf(fd[2]), n, 12) : new Date(h.getFullYear(), h.getMonth() - 1, n, 12); if (d.getDate() === n) return R(d, d, `el ${fecha(f(d))}`, 'dia'); }
    const m = MES.findIndex(x => q.includes(` ${x} `)); if (m >= 0) { const y = m > h.getMonth() ? h.getFullYear() - 1 : h.getFullYear(), a = new Date(y, m, 1, 12), fin = new Date(y, m + 1, 0, 12); return R(a, fin > h ? h : fin, 'en ' + MES[m] + (y !== h.getFullYear() ? ' de ' + y : ''), 'mes'); }
    const w = DIAS.findIndex(x => new RegExp(` ${llano(x).trim()}s? `).test(q)); if (w >= 0) { const d = mas(h, -(((h.getDay() - w + 7) % 7) || 7)); return R(d, d, `el ${fecha(f(d))}`, 'dia'); }
    return null;
  }
  function entiende(txt) {
    const q = llano(txt); if (q.trim().length < 4) return null; const t = cuando(q);
    const canal = / uber /.test(q) ? 'uber' : / glovo /.test(q) ? 'glovo' : / (delivery|domicilio|reparto) /.test(q) ? 'delivery' : / (sala|tienda|mostrador|tpv|en el local) /.test(q) ? 'local' : '';
    const local = (CTX().locales.find(l => q.includes(' ' + llano(nomL(l.id)).trim().replace(/^los /, '') + ' ')) || {}).id || '';
    const pre = / (cuanto|cuanta|cuantos|cuantas|cual|que|cuando|como) /.test(q), vende = / (vend\w*|venta|ventas|factur\w*|ingres\w*|hicimos|hemos hecho|caja hecha) /.test(q);
    let que = '';
    if (/ (prevision|previsto|acabar\w*|terminar\w*|cerrar\w* el mes|llegar\w*) /.test(q) && !/ pedido/.test(q)) que = 'prevision';
    else if (/ ticket medio | gasta(n)? (cada|de media|por) | pedido medio /.test(q)) que = 'tm';
    else if (/ (mejor|peor) local | (que|cual) local | por local(es)? | entre locales | locales (que|van) /.test(q)) que = 'locales';
    else if (/ (mejor|peor|record) dia | dia (mas|menos|record|mejor|peor) | (que|cual) dia /.test(q)) que = / (peor|menos|flojo) /.test(q) ? 'peordia' : 'mejordia';
    else if (/ (hora|horas) (punta|mas|fuerte|se|pico|vend\w*) | (que|cual) hora /.test(q)) que = 'hora';
    else if (/ (os|nos|me) queda(n)? | neto | comision(es)? /.test(q) && (canal && canal !== 'local' || / neto /.test(q))) que = 'neto';
    else if (/ (producto|productos|plato|platos|burrito|burritos) /.test(q) && / (mas|menos|estrella|mejor|peor|top|vend\w*) /.test(q) || / lo (mas|menos) (vendido|pedido) | se vende (mas|menos) /.test(q)) que = / (menos|peor) /.test(q) ? 'bajos' : 'top';
    else if ((pre || t) && / (pedido|pedidos|ticket|tickets|comanda|comandas|clientes) /.test(q)) que = 'n';
    else if ((vende || / cuanto /.test(q)) && (t || pre || canal || local) || t && (canal || local) || / ventas (de )?(hoy|ayer) /.test(q)) que = 'eur';
    else if (t && q.trim().split(' ').length <= 3 && !/ (turno|horario|menu|abrir|reservas?|caja) /.test(q)) que = 'eur';
    if (!que) return null;
    // ¿Pregunta por un producto concreto? Se mira al contestar, cuando ya están los productos cargados.
    const resto = (que === 'eur' || que === 'n') && pre ? q.replace(/ (cuanto|cuanta|cuantos|cuantas|cual|que|se|he|hemos|han|ha|vendido|vendidos|vendimos|vende|venden|vendemos|venta|ventas|de|del|en|el|la|los|las|este|esta|mes|semana|pasado|pasada|ayer|hoy|uber|glovo|delivery|sala|eats|pedidos?|tickets?)(?= )/g, ' ').replace(/ (cuanto|cuanta|cuantos|cuantas|que|se|he|hemos|de|del|en|el|la|los|las)(?= )/g, ' ').trim() : '';
    return { que, t, canal, local, resto };
  }

  const cs = c => c === 'delivery' ? ['uber', 'glovo'] : c ? [c] : ['local', 'uber', 'glovo'];
  const suma = (S, a, b, c) => { let eur = 0, n = 0; const d = []; for (let x = a; x <= b; x = f(mas(dia(x), 1))) { const o = S[x]; let e = 0; if (o) cs(c).forEach(k => { e += o[k].eur; n += o[k].n; }); eur += e; d.push([x, e]); } return { eur, n, d }; };
  const caja = (sub, big, p, extra = '', ir = '#analisis', irT = 'Ver el análisis', cls = '') => `<div class="pr"><small>${sub}</small><b class="${cls}">${big}</b><p>${p}</p>${extra}<a href="${ir}">${irT} →</a></div>`;
  const barras = (d, hi) => { if (d.length < 2 || d.length > 62) return ''; const m = Math.max(1, ...d.map(x => x[1])); return `<div class="pr-b">${d.map(([k, v], i) => `<i class="${i === hi ? 'on' : ''}" style="height:${v * 100 / m}%" data-tt="${esc(fecha(k, { weekday: 'long', day: 'numeric', month: 'short' }))}: ${eur0(v)}"></i>`).join('')}</div>`; };
  const lista = (L, fmt) => { const m = Math.max(1, ...L.map(x => x[1])); return `<ol>${L.map(([n, v]) => `<li><span>${esc(n)}</span><i><u style="width:${Math.max(1, v * 100 / m)}%"></u></i><b>${fmt(v)}</b></li>`).join('')}</ol>`; };
  // Con qué se compara: un día, con el mismo de la semana anterior; una semana, con la de antes; un mes, con los mismos días del anterior.
  function antes(t) { const a = dia(t.a), b = dia(t.b);
    if (t.tipo === 'dia') return { a: f(mas(a, -7)), b: f(mas(b, -7)), t: `el ${DIAS[a.getDay()]} anterior` };
    if (t.tipo === 'mes') { const pa = new Date(a.getFullYear(), a.getMonth() - 1, 1, 12), u = new Date(a.getFullYear(), a.getMonth(), 0).getDate(), entero = b.getDate() === new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate(); return { a: f(pa), b: f(new Date(pa.getFullYear(), pa.getMonth(), entero ? u : Math.min(u, b.getDate()), 12)), t: entero ? MES[pa.getMonth()] : `los mismos días de ${MES[pa.getMonth()]}` }; }
    const n = t.tipo === 'sem' ? 7 : Math.round((b - a) / 86400000) + 1; return { a: f(mas(a, -n)), b: f(mas(b, -n)), t: t.tipo === 'sem' ? 'los mismos días de la semana anterior' : `los ${n} días de antes` }; }

  async function responde(q) {
    const X = CTX(), ids = q.local ? [q.local] : X.local === '*' ? X.locales.map(l => l.id) : [X.local]; C.locales(X.locales);
    const NC = { uber: 'en Uber Eats', glovo: 'en Glovo', delivery: 'en Uber y Glovo', local: 'en sala y web' }[q.canal] || '', donde = ids.length > 1 ? 'todos los locales' : nomL(ids[0]), hoyF = f(new Date()), pie = [NC, donde].filter(Boolean).join(' · ');
    const mesA = { a: hoyF.slice(0, 8) + '01', b: hoyF, t: 'este mes', tipo: 'mes' };
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    if (['top', 'bajos', 'hora', 'prevision'].includes(q.que) || q.resto) {
      const D = await C.datos(ids, 28), en28 = 'últimos 28 días';
      if (q.que === 'prevision') { const M = C.mes(D), o = OP.objetivo ? OP.objetivo.lee(q.local || X.local) : 0; if (!M.van) return caja('Previsión del mes · ' + donde, 'Mañana', 'Hace falta al menos un día cerrado para calcularla.', '', '#panel', 'Ir al Panel', 'txt');
        return caja(`Previsión de ${MES[new Date().getMonth()]} · ${donde}`, eur0(M.fin), `Van <strong>${eur0(M.hecho)}</strong> hasta ayer.${M.prev ? ` Sería un ${p1(Math.abs((M.fin - M.prev) * 100 / M.prev))} % ${M.fin >= M.prev ? 'más' : 'menos'} que el mes pasado.` : ''}${o ? ` El objetivo es ${eur0(o)}.` : ''}`, '', '#panel', 'Ver la previsión'); }
      if (q.que === 'hora') { const M = Object.entries(C.mapa(D, 'eur', q.canal === 'delivery' ? '' : q.canal)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => { const [w, h] = k.split('|').map(Number); return [`${cap(DIAS[w])}, ${h % 24} a ${(h + 1) % 24} h`, v]; }); if (!M.length) return vacio(pie);
        return caja(`Hora más fuerte · ${pie} · ${en28}`, esc(M[0][0]), `Entran <strong>${eur0(M[0][1])}</strong> de media.`, lista(M, eur0), '#panel', 'Ver el mapa de horas', 'txt'); }
      if (q.resto) { const cl = q.resto.split(' ').filter(w => w.length > 2).map(w => w.replace(/(es|s)$/, '')); const L = cl.length ? D.prods.filter(o => cl.every(w => (' ' + norm(o.n)).includes(' ' + w))) : [];
        if (L.length) { const u = L.reduce((s, o) => s + o.u, 0), e = L.reduce((s, o) => s + o.e, 0); return caja(`${esc(L.length === 1 ? L[0].n : L.length + ' productos con «' + q.resto + '»')} · ${donde} · ${en28}`, num(u) + ' uds.', `Son <strong>${eur0(e)}</strong> entre todos los canales.${q.t ? ' Los productos se miran siempre en 28 días, no en el periodo que has escrito.' : ''}`, L.length > 1 ? lista(L.slice(0, 5).map(o => [o.n, o.u]), num) : '', '#informes', 'Ver productos'); }
      }
      if (q.que === 'top' || q.que === 'bajos') { const L = (q.que === 'top' ? D.prods.slice() : D.prods.filter(o => o.u >= 3).reverse()).sort((a, b) => q.que === 'top' ? b.u - a.u : a.u - b.u).slice(0, 5); if (!L.length) return vacio(pie);
        return caja(`${q.que === 'top' ? 'Lo más vendido' : 'Lo que menos se vende'} · ${donde} · ${en28}`, esc(L[0].n), `<strong>${num(L[0].u)} unidades</strong> y ${eur0(L[0].e)}, sumando sala, web, Uber y Glovo.`, lista(L.map(o => [o.n, o.u]), num), '#informes', 'Ver productos', 'txt'); }
    }
    const t = q.t || (q.que === 'eur' || q.que === 'n' ? mesA : { a: f(mas(new Date(), -28)), b: f(mas(new Date(), -1)), t: 'en los últimos 28 días', tipo: 'n' }), P = antes(t);
    const S = await OP.serieDiaria(ids, P.a < t.a ? P.a : t.a, t.b), A = suma(S, t.a, t.b, q.canal), hoyF_ = f(new Date());
    // Con hoy dentro del periodo, la comparación va hasta ayer en los dos lados: hoy está a medias. Y si al periodo de antes le faltan días guardados, no se compara.
    const corta = t.b === hoyF_ && t.a < hoyF_, A2 = corta ? suma(S, t.a, f(mas(dia(t.b), -1)), q.canal) : A, B = suma(S, P.a, corta ? f(mas(dia(P.b), -1)) : P.b, q.canal), con = L => L.d.filter(x => x[1] > 0).length, vale = con(B) >= con(A2) * .85 && con(B) > 0;
    const cab = x => `${x} ${t.t} · ${pie}`, hoy = t.b === hoyF, ojo = hoy && q.canal !== 'local' ? (t.a === hoyF ? ' Uber, Glovo y Last App de hoy llegan mañana.' : ' Lo de Uber y Glovo de hoy llega mañana.') : '';
    if (!A.eur && !A.n) return vacio(pie, t.t, ojo);
    const vs = (a, b, fm) => !b || !vale || t.a === hoyF ? '' : ` ${corta ? 'Hasta ayer, un' : 'Un'} <strong>${p1(Math.abs((a - b) * 100 / b))} % ${a >= b ? 'más' : 'menos'}</strong> que ${P.t} (${fm(b)}).`;
    if (q.que === 'mejordia' || q.que === 'peordia') { const L = A.d.filter(x => x[1] > 0 && x[0] !== hoyF), g = L.slice().sort((x, y) => q.que === 'mejordia' ? y[1] - x[1] : x[1] - y[1])[0]; if (!g) return vacio(pie, t.t); return caja(cab(q.que === 'mejordia' ? 'Mejor día' : 'Día más flojo'), cap(fecha(g[0], { weekday: 'long', day: 'numeric', month: 'short' })), (m => `Se vendieron <strong>${eur0(g[1])}</strong>, un ${Math.round(Math.abs(g[1] - m) * 100 / m)} % ${g[1] >= m ? 'más' : 'menos'} que un día medio de ese periodo.`)(L.reduce((s, x) => s + x[1], 0) / L.length), barras(A.d, A.d.findIndex(x => x[0] === g[0])), '#panel', 'Ver la evolución', 'txt'); }
    if (q.que === 'locales') { const tot = {}; Object.entries(S).forEach(([k, o]) => { if (k >= t.a && k <= t.b) Object.entries(o.porLocal).forEach(([l, z]) => { tot[l] = (tot[l] || 0) + cs(q.canal).reduce((s, c) => s + (z[c] ? z[c].eur : 0), 0); }); }); const L = Object.entries(tot).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([l, v]) => [nomL(l), v]); if (!L.length) return vacio(pie, t.t);
      return caja(cab('Ventas por local'), esc(L[0][0]), `Lleva <strong>${eur0(L[0][1])}</strong>${L[1] ? `, ${eur0(L[0][1] - L[1][1])} más que ${esc(L[1][0])}` : ''}.${ojo}${ids.length < 2 ? ' Elige «Todos los locales» arriba para compararlos.' : ''}`, lista(L, eur0), '#panel', 'Ver por local', 'txt'); }
    if (q.que === 'neto') { let v = 0, n = 0; for (const [k, o] of Object.entries(S)) if (k >= t.a && k <= t.b) { v += o.uber.conNeto || 0; n += o.uber.neto || 0; } if (!v || q.canal === 'glovo') return caja(cab('Lo que os queda'), 'Sin ese dato', q.canal === 'glovo' ? 'Glovo cobra la comisión en factura, así que no viene en los datos de cada día.' : 'Uber aún no ha cerrado esos días.', '', '#delivery', 'Ver Delivery', 'txt');
      return caja(`Lo que os queda de Uber ${t.t} · ${donde}`, eur0(n), `De <strong>${eur0(v)}</strong> vendidos en días ya cerrados: ${Math.round(n * 100 / v)} de cada 100 €, después de comisión, anuncios y promociones.${q.canal !== 'uber' ? ' Glovo cobra aparte, en factura.' : ''}`, '', '#delivery', 'Ver Delivery'); }
    if (q.que === 'tm') { if (!A.n) return vacio(pie, t.t); const a = A.eur / A.n, b = B.n ? B.eur / B.n : 0; return caja(cab('Ticket medio'), euros(Math.round(a)), `${num(A.n)} tickets y pedidos.${vs(A2.n ? A2.eur / A2.n : a, b, x => euros(Math.round(x)))}`, '', '#analisis'); }
    if (q.que === 'n') return caja(cab('Tickets y pedidos'), num(A.n), `Suman <strong>${eur0(A.eur)}</strong>.${vs(A2.n, B.n, num)}${ojo}`, '', '#analisis');
    const partes = q.canal ? '' : ['local', 'uber', 'glovo'].map(c => [c, suma(S, t.a, t.b, c).eur]).filter(x => x[1]).map(([c, v]) => `${C.CANAL[c][0]} ${eur0(v)}`).join(' · ');
    return caja(cab('Ventas'), A.eur < 1000000 ? euros(A.eur) : eur0(A.eur), `${num(A.n)} tickets y pedidos.${vs(A2.eur, B.eur, eur0)}${partes ? `<br>${partes}.` : ''}${ojo}`, barras(A.d, -1), q.canal && q.canal !== 'local' ? '#delivery' : '#analisis', q.canal && q.canal !== 'local' ? 'Ver Delivery' : 'Ver el análisis');
  }
  const vacio = (pie, t = '', ojo = '') => caja([t && t.charAt(0).toUpperCase() + t.slice(1), pie].filter(Boolean).join(' · '), 'Sin ventas', `No hay ventas guardadas en la app para eso.${ojo}`, '', '#panel', 'Ir al Panel', 'txt');
  const ejemplos = () => `<div class="pr-ej">${['Ventas de ayer', 'Uber este mes', 'Mejor día del mes', 'Lo más vendido', '¿Cómo acabará el mes?', '¿Qué hora es la más fuerte?'].map(x => `<button type="button" data-ej>${x}</button>`).join('')}</div>`;
  OP.pregunta = { entiende, responde, ejemplos };
})();
