/* ÓRALE PADRE · admin · claves: lo que los datos enseñan de un vistazo
   Un solo motor para Recomendaciones, Panel, Pedidos, Gasto, Marketing y Rentabilidad.
   · OP.claves.datos(ids, n)     → pedidos de sala, web, Last App, Uber y Glovo de los últimos n días completos, y de los n anteriores.
   · OP.claves.hallazgos(D)      → curiosidades y avisos, cada uno con su cifra y su dibujo. Con pocos datos no salen.
   · OP.claves.decisiones(D)     → estudio publicado + dato propio + qué hacer. Los estudios se han comprobado uno a uno el 22/12/2026;
                                    cada uno lleva su enlace y su «ojo», porque ninguno se hizo en un mexicano de Sevilla.
   Nada se guarda en el servidor. Los importes van en céntimos y con IVA salvo que se diga otra cosa. */
(function () {
  'use strict';
  const OP = window.OP, { api, euros } = OP;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p1 = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const pc = (a, b) => b ? a * 100 / b : 0;
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES', { useGrouping: 'always' }) + ' €';
  const num = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
  const f = d => d.toLocaleDateString('sv-SE');
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, '').split('·')[0].replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(burro|burrito) /, '');
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const plural = w => DIAS[w].endsWith('s') ? DIAS[w] : DIAS[w] + 's';
  const SEM = [1, 2, 3, 4, 5, 6, 0];
  const CANAL = { local: ['Sala y web', 'var(--local)'], uber: ['Uber Eats', 'var(--uber)'], glovo: ['Glovo', 'var(--glovo)'] };
  const mediana = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const corto = (t, n = 30) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

  /* ══ Datos ══ */
  const FH = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // Lo que entra pasada la medianoche es de la noche anterior.
  function momento(iso) { let [dia, h] = FH.format(new Date(iso)).split(' '); h = +h.slice(0, 2); if (h < 5) { const x = new Date(dia + 'T12:00'); x.setDate(x.getDate() - 1); dia = f(x); h += 24; } return { dia, h, w: new Date(dia + 'T12:00').getDay() }; }
  const lunes = x => { const z = new Date(x); z.setHours(0, 0, 0, 0); z.setDate(z.getDate() - ((z.getDay() + 6) % 7)); return z; };
  async function tramos(fn, local, d, h) {   // cortes en lunes, como en Recomendaciones: así comparten la caché
    const T = []; for (let a = new Date(d); a < h;) { const s = lunes(a); s.setDate(s.getDate() + 7); const b = new Date(Math.min(h, s)); T.push([a.toISOString(), b.toISOString()]); a = b; }
    return (await Promise.all(T.map(([a, b]) => fn(local, a, b)))).flat();
  }
  const memo = new Map();
  function datos(ids, n = 28) {
    const k = ids.slice().sort().join(',') + '|' + n + '|' + f(new Date()), g = memo.get(k);
    if (g && Date.now() - g.t < 300000) return g.p;
    const p = lee(ids, n); memo.set(k, { p, t: Date.now() }); p.catch(() => memo.delete(k)); return p;
  }
  async function lee(ids, n) {
    const h = new Date(); h.setHours(0, 0, 0, 0); const d = new Date(h); d.setDate(d.getDate() - n); const dp = new Date(d); dp.setDate(dp.getDate() - n);
    const ayer = new Date(h); ayer.setDate(ayer.getDate() - 1); const antes = new Date(d); antes.setDate(antes.getDate() - 1);
    const mesP = new Date(h.getFullYear(), h.getMonth() - 1, 1), s56 = new Date(h); s56.setDate(s56.getDate() - 56);
    const iniS = new Date(Math.min(mesP, s56));
    const tk = (l, a, b) => tramos((x, y, z) => api.ticketsEntre(x, y, z), l, a, b).then(r => r.filter(t => !t.anulado));
    const im = (l, a, b) => tramos((x, y, z) => api.ventasImportadasEntre(x, y, z), l, a, b).then(r => r.filter(v => v.estado === 'pagada'));
    const [act, ant, del, delP, serie, cartas, costes, fichas] = await Promise.all([
      Promise.all(ids.map(async l => ({ l, t: await tk(l, d, h), i: await im(l, d, h) }))), Promise.all(ids.map(async l => ({ l, t: await tk(l, dp, d), i: await im(l, dp, d) }))),
      api.deliveryEntre(f(d), f(ayer)), api.deliveryEntre(f(dp), f(antes)), OP.serieDiaria(ids, f(iniS), f(ayer)),
      Promise.all(ids.map(l => api.carta(l).catch(() => ({})))), Promise.all(ids.map(l => api.costes(l).catch(() => ({})))), api.googleFichas ? api.googleFichas().catch(() => ({})) : {}]);
    const mio = r => ids.includes(r.local);
    const une = (locs, filas) => { const P = [];
      locs.forEach(({ l, t, i }) => { t.forEach(x => P.push({ local: l, canal: 'local', ...momento(x.fecha), total: x.total, items: (x.lineas || []).filter(z => z.unitario > 0).map(z => ({ id: z.producto, n: z.nombre, u: +z.cantidad, e: z.unitario * z.cantidad })) }));
        i.forEach(x => P.push({ local: l, canal: 'local', ...momento(x.fecha), total: x.total, items: [] })); });
      filas.forEach(r => ((r.detalle && r.detalle.pedidos) || []).forEach(x => { if (x.estado && x.estado !== 'completado') return; const hh = parseInt(x.hora, 10); if (!(hh >= 0) || !(x.sub > 0)) return; const c = v => Math.round((+v || 0) * 100);
        // En Uber y Glovo la fecha de la fila es la del parte: las 00 h son el final de esa noche.
        P.push({ local: r.local, canal: r.plataforma, dia: r.fecha, h: hh < 5 ? hh + 24 : hh, w: new Date(r.fecha + 'T12:00').getDay(), total: c(x.sub), promo: c(x.promo), neto: x.neto == null ? null : c(x.neto), reembolso: c(x.reembolso), comision: c(x.comision), nuevo: typeof x.nuevo === 'boolean' ? x.nuevo : null,
          items: (x.items || []).map(z => ({ n: z.nombre, u: +z.uds || 1, e: c(z.eur) })) }); }));
      return P; };
    const filas = del.filter(mio), filasP = delP.filter(mio);
    const D = { ids, n, d, h, peds: une(act, filas), prev: une(ant, filasP), filas, filasP, serie, cartas, costes: Object.assign({}, ...costes), fichas: fichas || {} };
    D.nDel = filas.reduce((s, r) => s + (+r.pedidos || 0), 0); D.nDet = D.peds.filter(p => p.canal !== 'local').length;
    D.prods = productos(D.peds, filas, D); D.prodsP = productos(D.prev, filasP, D);
    return D;
  }
  // Productos de todos los canales, juntando el mismo nombre. Si un día de delivery no trae pedido a pedido, se usa su lista de productos.
  function productos(P, filas, D) {
    const M = new Map(), pon = (id, n, u, e) => { const k = norm(n); if (!k || /^(a nombre|varios|descuento|propina|parte \d|bolsa)/.test(k)) return; const o = M.get(k) || { k, n, id: null, u: 0, e: 0 }; o.u += u; o.e += e; if (id && !o.id) { o.id = id; o.n = n; } M.set(k, o); };
    P.forEach(p => { if (p.canal === 'local') p.items.forEach(i => pon(i.id, i.n, i.u, i.e)); });
    filas.forEach(r => { const t = r.detalle || {}, L = (t.productos || []).length ? t.productos.map(x => [x.nombre || x.producto, +(x.uds || x.unidades || 0), Math.round((+x.ventas_eur || 0) * 100)]) : (t.pedidos || []).flatMap(x => (x.items || []).map(i => [i.nombre, +i.uds || 1, Math.round((+i.eur || 0) * 100)]));
      L.forEach(([n, u, e]) => { if (u > 0 && e > 0) pon(null, n, u, e); }); });
    const L = [...M.values()].filter(o => o.u > 0 && o.e > 0).sort((a, b) => b.e - a.e);
    const catDe = new Map(), fichaDe = new Map(); D.cartas.forEach(c => { const m = {}; (c.categorias || []).forEach(k => (k.productos || []).forEach(id => { if (!m[id] && !/promo|3x2/i.test(k.nombre)) m[id] = k.nombre; }));
      (c.productos || []).forEach(p => { const k = norm(p.nombre); if (!fichaDe.has(k)) { fichaDe.set(k, p); catDe.set(k, m[p.id] || ''); } }); });
    L.forEach(o => { const fi = fichaDe.get(o.k); o.cat = catDe.get(o.k) || ''; o.precio = fi ? fi.precio : null; const c = D.costes[(fi && fi.id) || o.id]; o.coste = c && c.coste != null ? c.coste : null; o.margen = o.coste != null && o.precio ? o.precio / 1.1 - o.coste : null; });
    return L;
  }
  // Mapa día × hora: medias por día de la semana (en 28 días hay 4 lunes, 4 martes…)
  function mapa(D, que = 'eur', canal = '') {
    const M = {}, nd = {}; for (let x = new Date(D.d); x < D.h; x.setDate(x.getDate() + 1)) nd[x.getDay()] = (nd[x.getDay()] || 0) + 1;
    D.peds.forEach(p => { if (canal && p.canal !== canal) return; const k = p.w + '|' + p.h; M[k] = (M[k] || 0) + (que === 'eur' ? p.total : 1); });
    Object.keys(M).forEach(k => { M[k] /= nd[k.split('|')[0]] || 1; });
    return M;
  }

  /* ══ Dibujos (HTML ligero; el detalle sale al pasar el dedo o el ratón) ══ */
  const V = {
    barras(vals, etq, hi, tt) { const m = Math.max(1, ...vals); return `<div class="cv-barras${etq ? ' con' : ''}" aria-hidden="true">${vals.map((v, i) => `<i class="${i === hi ? 'on' : ''}"${tt ? ` data-tt="${esc(tt(v, i))}"` : ''}><u style="height:${Math.max(v ? 6 : 2, pc(v, m))}%"></u>${etq ? `<small>${etq[i]}</small>` : ''}</i>`).join('')}</div>`; },
    anillo(p, txt, sub, color = 'var(--burdeos)') { return `<div class="cv-anillo" style="--v:${Math.max(0, Math.min(100, p))};--c:${color}"><b>${txt}</b>${sub ? `<small>${sub}</small>` : ''}</div>`; },
    linea(L, fmt) { const m = Math.max(1, ...L.map(x => x.v)); return `<ul class="cv-lineas">${L.map(x => `<li><span title="${esc(x.n)}">${esc(x.n)}</span><i><u style="width:${Math.max(2, pc(x.v, m))}%;${x.c ? 'background:' + x.c : ''}"></u></i><b>${fmt(x.v, x)}</b>${x.s ? `<small>${x.s}</small>` : ''}</li>`).join('')}</ul>`; },
    puntos(n, tot) { const t = Math.min(tot, 40), on = Math.max(1, Math.round(n * t / tot)); return `<div class="cv-puntos" aria-hidden="true">${Array.from({ length: t }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`; },
    partes(L) { const t = L.reduce((s, x) => s + x.v, 0) || 1; return `<div class="cv-partes" aria-hidden="true">${L.filter(x => x.v > 0).map(x => `<i style="flex:${x.v};background:${x.c}" data-tt="${esc(x.n)}: ${p1(pc(x.v, t))} %"></i>`).join('')}</div>`; },
    dos(a, b, na, nb) { const m = Math.max(a, b, 1); return `<div class="cv-dos" aria-hidden="true"><span>${na}</span><i><u class="off" style="width:${pc(a, m)}%"></u></i><span>${nb}</span><i><u style="width:${pc(b, m)}%"></u></i></div>`; },
    calor(M, que) {
      const hs = [...new Set(Object.keys(M).map(k => +k.split('|')[1]))].sort((a, b) => a - b); if (!hs.length) return '<p class="nota">Sin pedidos con hora en este periodo.</p>';
      const H = []; for (let h = hs[0]; h <= hs[hs.length - 1]; h++) if (SEM.some(w => M[w + '|' + h])) H.push(h);
      const m = Math.max(...Object.values(M)), fmt = v => que === 'eur' ? eur0(v) : p1(v) + (Math.round(v * 10) === 10 ? ' pedido' : ' pedidos');
      return `<div class="cv-calor-w"><table class="cv-calor"><thead><tr><th><span class="sr-solo">Día</span></th>${H.map(h => `<th scope="col">${h % 24}</th>`).join('')}</tr></thead><tbody>${SEM.map(w => `<tr><th scope="row">${DIAS[w].slice(0, 3)}</th>${H.map(h => { const v = M[w + '|' + h] || 0, a = v / m;
        return `<td data-tt="${plural(w)}, ${h % 24}–${(h + 1) % 24} h: ${v ? fmt(v) + ' de media' : 'nada'}"><i style="background:${v ? `color-mix(in srgb, var(--calor1) ${Math.round(12 + a * 88)}%, var(--calor0))` : 'var(--calor-v)'}"></i></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="cv-escala"><span>menos</span><i></i><span>más · máximo ${fmt(m)}/hora</span></div>`; },
  };
  // Un solo globo de ayuda para todos los dibujos
  { let g = null; const ver = (el, x, y) => { if (!g) { g = document.createElement('div'); g.className = 'cv-tt'; g.setAttribute('role', 'status'); document.body.append(g); } g.textContent = el.dataset.tt; g.hidden = false; const r = g.getBoundingClientRect(); g.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + 'px'; g.style.top = (y - r.height - 14 < 8 ? y + 18 : y - r.height - 14) + 'px'; };
    document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-tt]'); if (t) ver(t, e.clientX, e.clientY); else if (g) g.hidden = true; }, { passive: true });
    document.addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('[data-tt]'); if (t) ver(t, e.clientX, e.clientY); }, { passive: true });
    addEventListener('scroll', () => { if (g) g.hidden = true; }, { passive: true, capture: true }); }

  /* ══ Cálculos compartidos ══ */
  function parejas(P) {
    const cu = new Map(), par = new Map(), nom = new Map(); let n = 0;
    P.forEach(p => { const s = [...new Set(p.items.map(i => { const k = norm(i.n); if (!nom.has(k)) nom.set(k, i.n); return k; }).filter(Boolean))].sort(); if (!s.length) return; n++;
      s.forEach(k => cu.set(k, (cu.get(k) || 0) + 1)); for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) { const k = s[i] + '|' + s[j]; par.set(k, (par.get(k) || 0) + 1); } });
    return [...par].map(([k, v]) => { const [a, b] = k.split('|'), ca = cu.get(a), cb = cu.get(b), menos = ca < cb ? a : b, mas = menos === a ? b : a; return { a: nom.get(menos), b: nom.get(mas), v, pct: pc(v, Math.min(ca, cb)), lift: v * n / (ca * cb) }; })
      .filter(x => x.v >= 5).sort((x, y) => y.v - x.v);
  }
  // Regalo a partir de T €: el siguiente múltiplo de 5 € por encima del pedido típico
  function umbral(P) { const t = P.map(p => p.total).filter(v => v > 0); if (t.length < 40) return null; const med = mediana(t); let T = Math.ceil(med / 500) * 500; if (T - med < 150) T += 500; const cerca = t.filter(v => v >= T - 500 && v < T); return { T, med, n: cerca.length, tot: t.length, falta: cerca.length ? cerca.reduce((s, v) => s + T - v, 0) / cerca.length : 0 }; }
  function porCanal(D) { const R = {}; ['local', 'uber', 'glovo'].forEach(c => { const P = D.peds.filter(p => p.canal === c), con = P.filter(p => p.items.length); if (!P.length) return;
    R[c] = { n: P.length, eur: P.reduce((s, p) => s + p.total, 0), tm: P.reduce((s, p) => s + p.total, 0) / P.length, items: con.length ? con.reduce((s, p) => s + p.items.reduce((x, i) => x + i.u, 0), 0) / con.length : null, uno: con.length ? pc(con.filter(p => p.items.reduce((x, i) => x + i.u, 0) === 1).length, con.length) : null }; }); return R; }
  // Mes en curso: lo vendido hasta ayer + cada día que falta a la media de su día de la semana (últimos 56 días)
  function mes(D) {
    const hoy = new Date(D.h), m = f(hoy).slice(0, 7), mp = f(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)).slice(0, 7), dias = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
    const T = o => o.local.eur + o.uber.eur + o.glovo.eur, S = Object.entries(D.serie), c56 = new Date(D.h); c56.setDate(c56.getDate() - 56);
    const W = Array.from({ length: 7 }, () => []); S.forEach(([k, o]) => { if (k >= f(c56) && T(o) > 0) W[new Date(k + 'T12:00').getDay()].push(T(o)); });
    const med = w => W[w].length ? W[w].reduce((a, b) => a + b, 0) / W[w].length : 0;
    const act = [], prev = []; let a = 0, b = 0; S.forEach(([k, o]) => { if (k.startsWith(m)) { a += T(o); act.push(a); } if (k.startsWith(mp)) { b += T(o); prev.push(b); } });
    const proy = [a]; for (let i = act.length + 1; i <= dias; i++) proy.push(proy[proy.length - 1] + med(new Date(hoy.getFullYear(), hoy.getMonth(), i).getDay()));
    return { hecho: a, fin: proy[proy.length - 1], prev: b, act, prevAc: prev, proy, dias, van: act.length, W: W.map((x, w) => med(w)) };
  }
  function flash(D) {   // pedidos de delivery que salieron con un descuento del 40 % o más a vuestro cargo
    const L = D.peds.filter(p => p.canal !== 'local' && !p.reembolso).map(p => ({ p, d: p.canal === 'glovo' ? (p.neto == null ? 0 : p.total - p.neto - p.comision) : p.promo || 0 })).filter(x => x.d >= x.p.total * 0.4);
    return { n: L.length, coste: L.reduce((s, x) => s + x.d, 0), eur: L.reduce((s, x) => s + x.p.total, 0) };
  }
  // Deja más € que la mitad de su categoría y se pide menos que la mitad: conviene enseñarlo más
  function joya(D) { const L = D.prods.filter(o => o.margen > 0 && o.u >= 4); const c = []; const G = {}; L.forEach(o => (G[o.cat || '—'] = G[o.cat || '—'] || []).push(o));
    Object.values(G).forEach(g => { if (g.length < 4) return; const mm = mediana(g.map(o => o.margen)), mu = mediana(g.map(o => o.u)); g.forEach(o => { if (o.margen > mm && o.u < mu) c.push({ ...o, mm, mu }); }); });
    return c.sort((a, b) => (b.margen - b.mm) * b.mu - (a.margen - a.mm) * a.mu)[0] || null; }

  /* ══ Hallazgos ══ */
  function hallazgos(D) {
    const H = [], P = D.peds, add = x => H.push(x); if (P.length < 30) return H;
    const eurT = P.reduce((s, p) => s + p.total, 0);
    // Hora de oro
    { const M = mapa(D), N = mapa(D, 'n'), [k, v] = Object.entries(M).sort((a, b) => b[1] - a[1])[0], [w, h] = k.split('|').map(Number), hs = []; for (let x = Math.max(12, h - 4); x <= Math.min(24, h + 3); x++) hs.push(x);
      add({ id: 'pico', peso: 100, area: 'Horas', ico: 'fuego', big: eur0(v), titulo: `Tu hora de oro: ${DIAS[w]} de ${h % 24} a ${(h + 1) % 24}`, txt: `Entran ${p1(N[k])} pedidos de media${N[k] >= 2 ? `, uno cada ${Math.round(60 / N[k])} minutos` : ''}. Es la hora en la que más caro sale fallar.`, viz: V.barras(hs.map(x => M[w + '|' + x] || 0), hs.map(x => x % 24), hs.indexOf(h), x => eur0(x)), ir: '#informes', irTxt: 'Ver horas', sec: ['panel', 'pedidos', 'marketing'] }); }
    // Pocos productos sostienen la venta
    { const L = D.prods, t = L.reduce((s, o) => s + o.e, 0); if (L.length >= 10 && t) { let a = 0, i = 0; while (a < t / 2) a += L[i++].e;
      add({ id: 'pareto', peso: 80, area: 'Carta', ico: 'diana', big: `${i} de ${L.length}`, titulo: `${i} producto${i > 1 ? 's hacen' : ' hace'} la mitad de la venta`, txt: `${L.slice(0, 3).map(o => esc(corto(o.n, 24))).join(', ')}${i > 3 ? '…' : ''}. Que no se agoten nunca: el resto de la carta vende la otra mitad.`, viz: V.puntos(i, L.length), ir: '#carta', irTxt: 'Abrir Carta', sec: ['gasto', 'pedidos', 'marketing'] }); } }
    // Lo que se pide junto
    { const L = parejas(P).filter(x => x.lift > 1.05 && !/combo|men[uú]/i.test(x.a + x.b)); const x = L[0]; if (x) add({ id: 'pareja', peso: 78, area: 'Carta', ico: 'pareja', big: `${Math.round(x.pct)} %`, titulo: `${esc(corto(x.a, 26))} + ${esc(corto(x.b, 26))}`, txt: `De cada 100 que piden el primero, ${Math.round(x.pct)} añaden el segundo (${x.v} pedidos). Ya es un combo: sólo falta ponerle nombre.`, viz: V.anillo(x.pct, x.v, 'pedidos'), ir: '#marketing', irTxt: 'Crear menú', sec: ['pedidos', 'marketing', 'gasto'] }); }
    // Sube y baja: se compara el peso en unidades, no las unidades, para que no engañe un periodo con menos detalle
    { const tu = D.prods.reduce((s, o) => s + o.u, 0), tp = D.prodsP.reduce((s, o) => s + o.u, 0), A = new Map(D.prodsP.map(o => [o.k, o])); if (tu > 100 && tp > 100) {
      const L = D.prods.map(o => { const q = A.get(o.k); return { o, a: q ? pc(q.u, tp) : 0, b: pc(o.u, tu), up: q ? q.u : 0 }; }).filter(x => x.o.u + x.up >= 20 && x.up >= 5), sube = L.slice().sort((x, y) => (y.b - y.a) - (x.b - x.a))[0], baja = L.slice().sort((x, y) => (x.b - x.a) - (y.b - y.a))[0];
      const una = (x, up) => ({ id: up ? 'sube' : 'baja', peso: up ? 72 : 74, area: 'Carta', ico: up ? 'sube' : 'baja', tono: up ? 'bien' : 'ojo', big: `${up ? '+' : '−'}${Math.round(Math.abs(pc(x.b - x.a, x.a)))} %`, titulo: `${esc(corto(x.o.n, 30))} ${up ? 'está de moda' : 'pierde tirón'}`, txt: `Pasa de ${p1(x.a)} a ${p1(x.b)} de cada 100 productos vendidos frente a los ${D.n} días anteriores.${up ? ' Buen candidato para la próxima foto en redes.' : ' Mira si cambió la foto, el sitio en la carta o si estuvo agotado.'}`, viz: V.dos(x.a, x.b, 'Antes', 'Ahora'), ir: '#informes', irTxt: 'Ver productos', sec: up ? ['marketing', 'panel'] : ['marketing', 'gasto'] });
      if (sube && sube.a && pc(sube.b - sube.a, sube.a) >= 20) add(una(sube, true)); if (baja && baja.a && pc(baja.b - baja.a, baja.a) <= -20) add(una(baja, false)); } }
    // Una sola cosa por pedido
    { const c = P.filter(p => p.items.length), u = c.filter(p => p.items.reduce((s, i) => s + i.u, 0) === 1).length; if (c.length >= 40 && pc(u, c.length) >= 12) add({ id: 'uno', peso: 70, area: 'Ticket', ico: 'uno', tono: 'ojo', big: `${Math.round(pc(u, c.length))} %`, titulo: 'se lleva una sola cosa', txt: `${num(u)} de ${num(c.length)} pedidos con detalle. Si 1 de cada 5 añadiera algo de 3 €, serían ${eur0(u / 5 * 300)} más en ${D.n} días.`, viz: V.anillo(pc(u, c.length), Math.round(pc(u, c.length)) + ' %', '', 'var(--oro)'), ir: '#carta', irTxt: 'Revisar combos', sec: ['pedidos', 'marketing'] }); }
    // A punto de llegar
    { const x = umbral(P); if (x && x.n >= 10 && pc(x.n, x.tot) >= 7 && x.falta >= 100) add({ id: 'umbral', peso: 76, area: 'Ticket', ico: 'regalo', big: num(x.n), titulo: `pedidos se quedaron a un paso de ${x.T / 100} €`, txt: `Les faltaban ${euros(Math.round(x.falta))} de media. Un detalle gratis desde ${x.T / 100} € empuja justo a esos.`, viz: V.anillo(pc(x.n, x.tot), Math.round(pc(x.n, x.tot)) + ' %', 'del total'), ir: '#promos', irTxt: 'Crear promoción', sec: ['pedidos', 'marketing', 'panel'] }); }
    // Descuentos muy grandes
    { const x = flash(D); if (x.n >= 3) add({ id: 'flash', peso: 98, area: 'Delivery', ico: 'rayo', tono: 'mal', big: eur0(x.coste), titulo: `se fueron en ${x.n} pedidos con el 40 % o más de descuento`, txt: `Eran ${eur0(x.eur)} de venta en Uber y Glovo${x.eur ? `; os quedó el ${Math.round(100 - pc(x.coste, x.eur))} % antes de la comisión y del producto` : ''}. Revisa las ofertas flash.`, viz: V.partes([{ n: 'Descuento', v: x.coste, c: 'var(--mal)' }, { n: 'Cobrado antes de comisión', v: x.eur - x.coste, c: 'var(--resto)' }]), ir: '#delivery', irTxt: 'Ver delivery', sec: ['marketing', 'rentabilidad', 'panel'] }); }
    // Clientes nuevos (Uber lo dice pedido a pedido)
    { const c = P.filter(p => p.nuevo != null), n = c.filter(p => p.nuevo).length; if (c.length >= 25) { const q = pc(n, c.length); add({ id: 'nuevos', peso: 68, area: 'Clientes', ico: 'persona', big: `${Math.round(q)} %`, titulo: 'de los pedidos de Uber son de gente nueva', txt: q > 50 ? `${n} de ${c.length}. Os descubren bien; lo que falta es que vuelvan: tarjeta con QR en la bolsa y ventaja en el segundo pedido.` : `${n} de ${c.length}. Los demás repiten: son los que conviene llevar a la web, sin comisión.`, viz: V.partes([{ n: 'Nuevos', v: n, c: 'var(--burdeos)' }, { n: 'Repiten', v: c.length - n, c: 'var(--burdeos-s)' }]), ir: '#clientes', irTxt: 'Ver clientes', sec: ['marketing', 'pedidos'] }); } }
    // Fin de semana
    { const S = Object.entries(D.serie).filter(([k]) => k >= f(D.d)), W = Array(7).fill(0); S.forEach(([k, o]) => { W[new Date(k + 'T12:00').getDay()] += o.local.eur + o.uber.eur + o.glovo.eur; }); const t = W.reduce((a, b) => a + b, 0), q = pc(W[5] + W[6] + W[0], t); if (t) add({ id: 'finde', peso: 50, area: 'Ventas', ico: 'fiesta', big: `${Math.round(q)} %`, titulo: 'de la venta cae de viernes a domingo', txt: `Son 3 de 7 días (43 %). ${q > 55 ? 'Los turnos y las compras deberían ir igual de cargados a esos tres días.' : 'La semana está repartida: un buen punto de partida para crecer cualquier día.'}`, viz: V.barras(SEM.map(w => W[w]), SEM.map(w => DIAS[w][0].toUpperCase()), -1, x => eur0(x)), ir: '#analisis', irTxt: 'Ver día a día', sec: ['panel'] }); }
    // Ticket por canal
    { const C = Object.entries(porCanal(D)).filter(([, x]) => x.n >= 15).sort((a, b) => b[1].tm - a[1].tm); if (C.length > 1) { const a = C[0], z = C[C.length - 1]; add({ id: 'ticket', peso: 55, area: 'Ticket', ico: 'ticket', big: euros(Math.round(a[1].tm)), titulo: `El pedido más grande es el de ${CANAL[a[0]][0]}`, txt: `${euros(Math.round(a[1].tm - z[1].tm))} más que en ${CANAL[z[0]][0]}. En delivery hay que restarle la comisión.`, viz: V.linea(C.map(([c, x]) => ({ n: CANAL[c][0], v: x.tm, c: CANAL[c][1] })), v => euros(Math.round(v))), ir: '#analisis', irTxt: 'Ver canales', sec: ['pedidos', 'rentabilidad'] }); } }
    // Día récord
    { const S = Object.entries(D.serie).map(([k, o]) => ({ k, v: o.local.eur + o.uber.eur + o.glovo.eur })).filter(x => x.v).slice(-56), b = S.slice().sort((a, c) => c.v - a.v)[0]; if (S.length >= 21) { const m = S.reduce((s, x) => s + x.v, 0) / S.length, i = S.indexOf(b); add({ id: 'record', peso: 60, area: 'Ventas', ico: 'copa', tono: 'bien', big: eur0(b.v), titulo: `Récord: ${new Date(b.k + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}`, txt: `${p1(b.v / m)} veces un día normal. ¿Qué pasó ese día: partido, promo, lluvia, evento? Apúntalo y repítelo.`, viz: V.barras(S.slice(-28).map(x => x.v), null, S.length - 28 > i ? -1 : i - Math.max(0, S.length - 28), (v, j) => S.slice(-28)[j].k.slice(8) + '/' + S.slice(-28)[j].k.slice(5, 7) + ': ' + eur0(v)), ir: '#panel', irTxt: 'Ver evolución', sec: ['panel'] }); } }
    // Entre locales
    if (D.ids.length > 1) { const L = D.ids.map(id => { const s = (Q, F) => Q.filter(p => p.local === id && p.canal === 'local').reduce((a, p) => a + p.total, 0) + F.filter(r => r.local === id).reduce((a, r) => a + (+r.ventas || 0), 0); return { id, a: s(D.peds, D.filas), b: s(D.prev, D.filasP) }; }).filter(x => x.a && x.b).map(x => ({ ...x, d: pc(x.a - x.b, x.b) })).sort((a, b) => b.d - a.d);
      if (L.length > 1) add({ id: 'locales', peso: 90, area: 'Locales', ico: 'meta', big: `${L[0].d >= 0 ? '+' : '−'}${p1(Math.abs(L[0].d))} %`, titulo: `${esc(nomLocal(L[0].id))} es el que mejor va`, txt: `Frente a los ${D.n} días anteriores. El que más cuesta: ${esc(nomLocal(L[L.length - 1].id))} (${L[L.length - 1].d >= 0 ? '+' : '−'}${p1(Math.abs(L[L.length - 1].d))} %).`, viz: V.linea(L.map(x => ({ n: nomLocal(x.id), v: x.a })), (v, x) => eur0(v)), ir: '#panel', irTxt: 'Ver por local', sec: ['panel'] }); }
    // La curiosidad
    { const b = D.prods.filter(o => /^burr/i.test(o.n)).reduce((s, o) => s + o.u, 0), m = b * 0.2; if (b >= 100) add({ id: 'giralda', peso: 58, area: 'Curiosidad', ico: 'burrito', big: num(b), titulo: 'burritos en fila', txt: `A unos 20 cm cada uno son ${num(m)} metros: ${p1(m / 104)} Giraldas una encima de otra (sin contar los de los combos).`, viz: `<div class="cv-giralda" aria-hidden="true">${'<i></i>'.repeat(Math.min(8, Math.max(1, Math.round(m / 104))))}</div>`, ir: '#informes', irTxt: 'Ver productos', sec: [] }); }
    return H.sort((a, b) => b.peso - a.peso);
  }
  let NOM = {}; const nomLocal = id => NOM[id] || ({ tomares: 'Tomares', 'san-luis': 'San Luis', remedios: 'Los Remedios', 'sevilla-este': 'Sevilla Este' })[id] || id;

  /* ══ Estudios (comprobados el 22/12/2026) ══ */
  const E = {
    gratis: { t: 'Lo gratis pesa más que lo barato', c: 'Shampanier, Mazar y Ariely · Marketing Science, 2007', q: 'Al bajar un bombón corriente hasta 0 céntimos, la mayoría dejó el bombón bueno, aunque este también había bajado lo mismo. El cero atrae más de lo que vale.', o: 'Eran bombones en una mesa de universidad, no cenas.', u: 'https://ideas.repec.org/a/inm/ormksc/v26y2007i6p742-757.html' },
    sellos: { t: 'Una tarjeta ya empezada se termina antes', c: 'Kivetz, Urminsky y Zheng · Journal of Marketing Research, 2006', q: 'En una cafetería, la tarjeta de 12 sellos con 2 ya puestos se completó en 10 días; la de 10 sellos vacía, en 15. Las compras necesarias eran las mismas.', o: 'Era café diario: con burritos el ritmo será más lento.', u: 'https://business.columbia.edu/insights/chazen-global-insights/goal-gradient-hypothesis-resurrected-purchase-acceleration' },
    sitio: { t: 'El primero y el último de la lista se piden más', c: 'Dayan y Bar-Hillel · Judgment and Decision Making, 2011', q: 'El mismo plato llegó a pedirse hasta el doble al principio o al final de su categoría que en el centro.', o: '«Hasta el doble» es el máximo que midieron, no lo normal.', u: 'https://doaj.org/article/8931ec3128d243bfb6c0b5b56088d050' },
    espera: { t: 'La espera se paga dos veces', c: 'De Vries, Roy y De Koster · Journal of Operations Management, 2018', q: 'Con 94.404 clientes de un restaurante: más espera, más gente que se va y más tarda en volver. Sin colas, su simulación da casi un 15 % más de ingresos.', o: 'Un solo restaurante, en la India, y el 15 % es un techo teórico.', u: 'https://repub.eur.nl/pub/106497' },
    nota: { t: 'Una estrella más, entre un 5 y un 9 % más de ingresos', c: 'Luca · Harvard Business School, 2011', q: 'En Seattle, cada estrella más en Yelp fue unida a un 5–9 % más de ingresos en restaurantes independientes. En las cadenas, casi nada.', o: 'Es Yelp y otra época; en Google el efecto puede ser distinto.', u: 'https://econpapers.repec.org/RePEc:hbs:wpaper:12-016' },
    responder: { t: 'Responder reseñas sube la nota', c: 'Proserpio y Zervas · Marketing Science, 2017', q: 'Al empezar a responder, los hoteles recibieron un 12 % más de reseñas y subieron 0,12 estrellas de media.', o: 'Eran hoteles en TripAdvisor.', u: 'https://open.bu.edu/handle/2144/40312' },
    carta: { t: 'Más opciones no siempre es peor, salvo que cueste elegir', c: 'Chernev, Böckenholt y Goodman · Journal of Consumer Psychology, 2015', q: 'Tras revisar 99 resultados, lo que bloquea no es la cantidad: es que las opciones se parezcan, que haya prisa o que el cliente no sepa qué quiere.', o: 'Por eso importa más ordenar y agrupar que recortar por recortar.', u: 'https://www.kellogg.northwestern.edu/faculty/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual' },
    simbolo: { t: 'La carta de sala, sin el símbolo €', c: 'Yang, Kimes y Sessarego · Cornell, 2009', q: 'En un restaurante, quien vio el precio sólo con números gastó alrededor de un 8 % más que quien vio «$» o la palabra «dólares».', o: 'Un restaurante, 201 clientes; los propios autores avisan de que pesó mucho menos que cuánta gente había en la mesa.', u: 'https://ecommons.cornell.edu/entities/publication/1ca7d603-ee0c-4721-9003-91ca4f87cfa2' },
    menu: { t: 'Cada plato, por lo que se vende y por lo que deja', c: 'Kasavana y Smith · Menu Engineering, 1982', q: 'El método clásico: es popular si vende al menos el 70 % de lo que le tocaría a partes iguales, y rentable si deja más euros que la media.', o: 'No cuenta el tiempo de cocina de cada plato: tenlo tú en cuenta.', u: 'https://psu.pb.unizin.org/hmd329/chapter/ch9/' },
  };
  function decisiones(D) {
    const R = [], P = D.peds, add = (e, x) => R.push({ e, ...E[e], ...x }); if (P.length < 30) return R;
    const mesF = 30 / D.n;
    { const x = umbral(P); if (x && x.n >= 10 && pc(x.n, x.tot) >= 7 && x.falta >= 100) add('gratis', { dato: `${num(x.n)} pedidos se quedaron entre ${x.T / 100 - 5} y ${x.T / 100} €`, haz: `Pon un detalle gratis desde ${x.T / 100} € (patatas, salsa o bebida) en vez de un % de descuento.`, cuenta: `Si 1 de cada 10 llegara a ${x.T / 100} €: unos ${eur0(x.n / 10 * x.falta * mesF)} más de venta al mes, menos lo que cueste el regalo.`, ir: '#promos', irTxt: 'Crear promoción', sec: ['pedidos', 'marketing'] }); }
    { const j = joya(D); if (j) add('sitio', { dato: `${esc(j.n)} deja ${euros(Math.round(j.margen))} por unidad y sólo se pidió ${num(j.u)} veces`, haz: `Súbelo al primer puesto de «${esc(j.cat)}» dos semanas y compara.`, cuenta: `Si se pidiera un 30 % más: unos ${eur0(j.u * 0.3 * j.margen * mesF)} de margen al mes, si no le quita ventas a otro.`, ir: '#carta', irTxt: 'Ordenar la carta', sec: ['marketing', 'gasto'] }); }
    { const M = Object.values(mapa(D)).sort((a, b) => b - a), t = M.reduce((a, b) => a + b, 0), q = pc(M.slice(0, 5).reduce((a, b) => a + b, 0), t); if (M.length > 15) add('espera', { dato: `5 horas a la semana concentran el ${Math.round(q)} % de la venta con hora conocida`, haz: 'Mete el refuerzo de personal y toda la preparación en esas cinco, no repartido.', cuenta: `Cada 1 % de venta que se pierde por cola en esas horas son ${eur0(M.slice(0, 5).reduce((a, b) => a + b, 0) * 0.01 * 30 / 7)} al mes.`, ir: '#panel', irTxt: 'Ver mapa de horas', sec: ['panel', 'pedidos'] }); }
    { const c = P.filter(p => p.nuevo != null), n = c.filter(p => p.nuevo).length; add('sellos', { dato: c.length >= 25 ? `El ${Math.round(pc(n, c.length))} % de los pedidos de Uber son de clientes nuevos` : 'Todavía no hay tarjeta de fidelidad en marcha en los datos', haz: 'Tarjeta de 10 burritos, pero imprimida con 12 casillas y 2 ya selladas. Mételas en cada bolsa.', cuenta: 'Cuesta lo mismo que la de 10: el cliente compra los mismos burritos hasta el premio.', ir: '#clientes', irTxt: 'Ver clientes', sec: ['marketing'] }); }
    { const G = D.ids.map(id => ({ id, g: D.fichas[id] })).filter(x => x.g && x.g.nota).sort((a, b) => a.g.nota - b.g.nota)[0]; add('responder', { dato: G ? `${esc(nomLocal(G.id))}: ${p1(+G.g.nota)} estrellas en Google con ${num(G.g.total || 0)} reseñas` : 'Sin la ficha de Google conectada en este local', haz: 'Responde todas en 48 h, también las buenas, con dos líneas propias y sin plantilla.', cuenta: 'Coste: unos minutos al día.', ir: '#resenas', irTxt: 'Responder reseñas', sec: ['marketing'] }); }
    { const t = D.prods.reduce((s, o) => s + o.u, 0), cola = D.prods.filter(o => pc(o.u, t) < 0.5); if (cola.length >= 5) add('carta', { dato: `${cola.length} de ${D.prods.length} productos no llegan al 0,5 % de las unidades`, haz: 'Antes de quitarlos, agrúpalos y quédate con uno de cada pareja que se parezca. Los que usan un ingrediente sólo para ellos, fuera primero.', cuenta: `Todos juntos vendieron ${eur0(cola.reduce((s, o) => s + o.e, 0))} en ${D.n} días.`, ir: '#carta', irTxt: 'Revisar carta', sec: ['gasto', 'marketing'] }); }
    { const c = D.prods.filter(o => o.margen != null); if (c.length >= 6) { const peor = c.filter(o => o.u >= 10 && pc(o.coste, o.precio / 1.1) > 33).sort((a, b) => b.u - a.u)[0]; add('menu', { dato: peor ? `${esc(peor.n)}: ${num(peor.u)} vendidos con un food cost del ${p1(pc(peor.coste, peor.precio / 1.1))} % a precio de sala` : `${c.length} productos con coste real para poder clasificarlos`, haz: peor ? 'Es popular y deja poco: sube 0,30–0,50 €, ajusta la ración o véndelo con bebida.' : 'Revisa el mapa cada trimestre: protege las estrellas y mueve las joyas escondidas.', cuenta: peor ? `0,50 € más en ese producto: ${eur0(peor.u * 50 / 1.1 * mesF)} al mes sin IVA, si se vende igual y antes de la comisión de Uber y Glovo.` : '', ir: '#marketing', irTxt: 'Ver mapa de productos', sec: ['gasto', 'rentabilidad'] }); } }
    { const s = P.filter(p => p.canal === 'local'); if (s.length >= 30) add('simbolo', { dato: `Ticket medio en sala y web: ${euros(Math.round(s.reduce((a, p) => a + p.total, 0) / s.length))}`, haz: 'En la próxima carta impresa de un local quita el símbolo y deja sólo el número. En el resto, no: así comparas.', cuenta: 'Coste cero si ya vas a reimprimir. Mide el ticket medio 4 semanas.', ir: '#informes', irTxt: 'Ver ticket medio', sec: ['marketing', 'rentabilidad'] }); }
    return R;
  }

  /* ══ Piezas ══ */
  const tarjeta = (x, cls = '') => `<article class="cv-t ${x.tono || ''} ${cls}"><header><span aria-hidden="true">${OP.ico(x.ico)}</span><em>${esc(x.area)}</em></header><div class="cv-t-num">${x.big}</div><h3>${x.titulo}</h3><p>${x.txt}</p><div class="cv-t-viz">${x.viz || ''}</div>${x.ir ? `<a href="${x.ir}">${esc(x.irTxt)} →</a>` : ''}</article>`;
  const decision = x => `<article class="cv-d"><header><b>${esc(x.t)}</b><small>${esc(x.c)}</small></header>
      <dl><dt>Tu dato</dt><dd class="cv-d-dato">${x.dato}</dd><dt>Haz esto</dt><dd>${x.haz}</dd>${x.cuenta ? `<dt>La cuenta</dt><dd>${x.cuenta}</dd>` : ''}</dl>
      <details><summary>Qué dice el estudio</summary><p>${esc(x.q)}</p><p class="cv-ojo"><b>Ojo:</b> ${esc(x.o)}</p><a href="${x.u}" target="_blank" rel="noopener">Ver la fuente ↗</a></details>
      ${x.ir ? `<a class="b b-mini" href="${x.ir}">${esc(x.irTxt)} →</a>` : ''}</article>`;
  const deSec = (L, sec, n) => L.filter(x => (x.sec || []).includes(sec)).slice(0, n);
  const tiras = (H, sec, n = 4) => { const L = deSec(H, sec, n); return L.length ? `<div class="cv-ts">${L.map(x => tarjeta(x)).join('')}</div>` : ''; };
  const consejos = (L, tit = 'Decisiones con respaldo') => L.length ? `<div class="cv-ds-cab"><h2>${tit}</h2><p class="nota">Un estudio publicado, tu dato y qué hacer. Son experimentos hechos en otros sitios: pruébalos pequeño y mide.</p></div><div class="cv-ds">${L.map(decision).join('')}</div>` : '';
  const pie = D => `Calculado con ${num(D.peds.length)} pedidos de los últimos ${D.n} días completos${D.nDel > D.nDet ? ` · ${num(D.nDel - D.nDet)} pedidos de Uber y Glovo sin detalle de hora no entran en los mapas` : ''}`;
  // Pinta un bloque: enseña el hueco mientras carga y dice claramente si falla o si no hay datos.
  async function pinta(el, ids, n, fn) {
    if (!el) return; const v = el._v = (el._v || 0) + 1; if (!el.innerHTML) el.innerHTML = '<div class="cv-carga"></div>';
    try { const D = await datos(ids, n); if (el._v !== v) return; el.innerHTML = D.peds.length < 30 ? `<div class="panel"><p class="nota">Aún hay pocos pedidos (${D.peds.length}) en los últimos ${D.n} días para sacar conclusiones. Con 30 empiezan a salir las claves.</p></div>` : fn(D); }
    catch (e) { console.error(e); if (el._v !== v) return; el.innerHTML = '<div class="sec-fallo"><div><b>No se han podido calcular las claves</b><small>Los datos de esta parte no han cargado.</small></div><button type="button" class="b b-mini" data-cvre>Reintentar</button></div>'; el.querySelector('[data-cvre]').onclick = () => { el.innerHTML = ''; pinta(el, ids, n, fn); }; }
  }

  OP.claves = { datos, hallazgos, decisiones, mapa, mes, porCanal, parejas, umbral, joya, flash, V, E, tarjeta, tiras, consejos, deSec, pie, pinta, CANAL, DIAS, SEM, plural, eur0, p1, pc, num, esc, corto, mediana, norm, locales: L => { (L || []).forEach(l => { NOM[l.id] = l.nombre.replace(/^Órale Padre\s*/, ''); }); } };
})();
