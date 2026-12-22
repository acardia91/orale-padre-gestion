/* ÓRALE PADRE · admin · Recomendaciones
   Lee los datos de cada local (ventas, costes, carta, delivery, reseñas, reservas) y los compara con
   referencias habituales de hostelería para proponer qué hacer. No guarda nada en el servidor:
   lo marcado como «Hecho» se recuerda sólo en este navegador. */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
  const p1 = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const pc = (a, b) => b ? a * 100 / b : 0;
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const mediana = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const lista = (a, n = 4) => a.slice(0, n).map(esc).join(', ') + (a.length > n ? ` y ${a.length - n} más` : '');

  let LOCAL, LOCALES = [], DIASN = 28, filtro = '', cache = {};
  const nombreLocal = id => ((LOCALES.find(l => l.id === id) || {}).nombre || id).replace(/^Órale Padre\s*/, '');
  const hechas = () => { try { return JSON.parse(localStorage.getItem('op-rec-hechas') || '{}'); } catch (e) { return {}; } };
  const marcaHecha = (local, id, si) => { const h = hechas(); h[local] = h[local] || {}; if (si) h[local][id] = iso(new Date()); else delete h[local][id]; try { localStorage.setItem('op-rec-hechas', JSON.stringify(h)); } catch (e) {} };

  // Por semanas, para no toparse con el límite de filas de cada consulta.
  async function porTramos(fn, local, d, h) {
    // Cortes fijos cada lunes: los trozos ya pasados son siempre los mismos y la caché del navegador los reutiliza de un día para otro.
    const lunes = x => { const z = new Date(x); z.setHours(0, 0, 0, 0); z.setDate(z.getDate() - ((z.getDay() + 6) % 7)); return z; };
    const tramos = []; for (let a = new Date(d); a < h;) { const s = lunes(a); s.setDate(s.getDate() + 7); const b = new Date(Math.min(h, s)); tramos.push([a.toISOString(), b.toISOString()]); a = b; }
    return (await Promise.all(tramos.map(([a, b]) => fn(local, a, b).catch(() => [])))).flat();
  }

  let MENSUAL = null, AJ = null;
  async function comunes() {
    if (MENSUAL) return;
    const h = new Date(), d = new Date(h.getFullYear(), h.getMonth() - 2, 1), f = x => x.toLocaleDateString('sv-SE');
    [MENSUAL, AJ] = await Promise.all([api.deliveryMensual ? api.deliveryMensual(f(d), f(h)).catch(() => []) : [], api.ajustesDelivery ? api.ajustesDelivery().catch(() => ({})) : {}]);
    AJ = { uber: { comision_pct: 30, envase_eur: 0.5 }, glovo: { comision_pct: 30, envase_eur: 0.5 }, coste_pct_sin_detalle: 30, ...(AJ || {}) };
  }
  async function datosDe(local) {
    // Días completos, hasta ayer: hoy está a medias y Uber, Glovo y Last App llegan mañana (contarlo daba bajadas falsas).
    const h = new Date(); h.setHours(0, 0, 0, 0);
    const d = new Date(h); d.setDate(d.getDate() - DIASN);
    const dp = new Date(d); dp.setDate(dp.getDate() - DIASN);
    const fut = new Date(h); fut.setDate(fut.getDate() + 30);
    const imp = api.ventasImportadasEntre ? (l, a, b) => api.ventasImportadasEntre(l, a, b) : async () => [];
    const [ts, tsPrev, im, imPrev, carta, costes, deliv, delivPrev, fichas, gres, reservas, proximas] = await Promise.all([
      porTramos((l, a, b) => api.ticketsEntre(l, a, b), local, d, h), porTramos((l, a, b) => api.ticketsEntre(l, a, b), local, dp, d),
      porTramos(imp, local, d, h), porTramos(imp, local, dp, d),
      api.carta(local).catch(() => ({})), api.costes(local).catch(() => ({})),
      api.deliveryEntre(iso(d), iso(new Date(h.getTime() - 86400000))).catch(() => []),
      api.deliveryEntre(iso(dp), iso(new Date(d.getTime() - 86400000))).catch(() => []),
      api.googleFichas ? api.googleFichas().catch(() => ({})) : {}, api.googleResenas ? api.googleResenas(local).catch(() => []) : [],
      api.reservasEntre(local, d.toISOString(), h.toISOString()).catch(() => []),
      api.reservasEntre(local, new Date().toISOString(), fut.toISOString()).catch(() => []),
    ]);
    const pag = v => v.estado === 'pagada';
    return { local, d, h, ts, tsPrev, im: im.filter(pag), imPrev: imPrev.filter(pag), carta, costes,
      deliv: deliv.filter(r => r.local === local), delivPrev: delivPrev.filter(r => r.local === local),
      ficha: (fichas || {})[local], gres: (gres || []).filter(r => r.local === local), reservas, proximas,
      mes: ultimoMes(local) };
  }
  // Último mes con datos de plataforma para el local: { mes, uber, glovo, uberGen, glovoGen }
  function ultimoMes(local) {
    const ms = [...new Set((MENSUAL || []).map(r => r.mes))].sort(); const m = ms[ms.length - 1]; if (!m) return null;
    const de = (p, l) => ((MENSUAL.find(r => r.mes === m && r.plataforma === p && r.local === l) || {}).datos) || null;
    return { mes: m, uber: de('uber', local), glovo: de('glovo', local), uberGen: de('uber', 'general'), glovoGen: de('glovo', 'general') };
  }

  /* ══ Análisis ══ */
  function analiza(D) {
    const R = []; const add = r => R.push(r);
    const cats = (D.carta.categorias || []); const prodsCarta = (D.carta.productos || []);
    const idsDe = re => new Set(cats.filter(c => re.test(c.nombre || '')).flatMap(c => c.productos || []));
    const bebidas = idsDe(/bebida|refresco|cerveza/i), postres = idsDe(/postre|dulce/i);
    const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);

    // Ventas propias (sala + web) y periodo anterior
    const ventasT = sum(D.ts, t => t.total), ventasI = sum(D.im, v => v.total), ventas = ventasT + ventasI;
    const ventasPrev = sum(D.tsPrev, t => t.total) + sum(D.imPrev, v => v.total);
    const nT = D.ts.length + D.im.length, nPrev = D.tsPrev.length + D.imPrev.length;
    const tm = nT ? ventas / nT : 0, tmPrev = nPrev ? ventasPrev / nPrev : 0;
    const web = sum(D.ts.filter(t => !t.cuenta_id), t => t.total);
    // Líneas: coste real, productos, bebidas y postres
    const P = new Map(); let lineasV = 0, sinCoste = 0, baseCon = 0, gastoCon = 0, conBebida = 0, conPostre = 0, conLineas = 0;
    D.ts.forEach(t => { const ls = t.lineas || []; if (!ls.length) return; conLineas++;
      if (ls.some(l => bebidas.has(l.producto))) conBebida++; if (ls.some(l => postres.has(l.producto))) conPostre++;
      ls.forEach(l => { const v = l.unitario * l.cantidad; lineasV += v; const c = D.costes[l.producto];
        if (c) { baseCon += v / 1.1; gastoCon += c.coste * l.cantidad; } else sinCoste += v;
        const p = P.get(l.producto || l.nombre) || { id: l.producto, nombre: l.nombre, uds: 0, ventas: 0, coste: c ? c.coste : null };
        p.uds += l.cantidad; p.ventas += v; P.set(l.producto || l.nombre, p); }); });
    const fc = pc(gastoCon, baseCon);
    // Días y horas
    const porDia = {}, porHora = {}, fechasDia = {};
    const apunta = (f, v) => { const dt = new Date(f); const w = dt.getDay(); porDia[w] = (porDia[w] || 0) + v; (fechasDia[w] = fechasDia[w] || new Set()).add(iso(dt));
      const hh = +dt.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }); porHora[hh] = (porHora[hh] || 0) + v; };
    D.ts.forEach(t => apunta(t.fecha, t.total)); D.im.forEach(v => apunta(v.fecha, v.total));
    // Delivery
    const dv = { ventas: sum(D.deliv, r => r.ventas), pedidos: sum(D.deliv, r => r.pedidos), neto: sum(D.deliv, r => r.neto), netoDe: sum(D.deliv.filter(r => r.neto != null), r => r.ventas),
      malos: sum(D.deliv, r => (r.cancelados || 0) + (r.errores || 0)), uber: sum(D.deliv.filter(r => r.plataforma === 'uber'), r => r.ventas), glovo: sum(D.deliv.filter(r => r.plataforma === 'glovo'), r => r.ventas) };
    const dvPrev = sum(D.delivPrev, r => r.ventas);
    const total = ventas + dv.ventas, totalPrev = ventasPrev + dvPrev;
    const val = (p, t) => { const a = D.deliv.filter(r => r.plataforma === p && r.valoracion != null && (r.valoracion_tipo || t) === t).map(r => +r.valoracion); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

    /* ── Reglas ── */
    if (!total) add({ id: 'sin-datos', nivel: 'idea', area: 'Datos', titulo: 'Aún no hay ventas registradas en este periodo',
      dato: 'Sin tickets ni delivery', porque: 'Las recomendaciones salen de las ventas del TPV, la web y el delivery. En cuanto haya datos, aparecerán aquí.', ir: '#panel', irTxt: 'Ver Panel' });

    // 1 · Tendencia
    if (totalPrev > 0 && total > 0) { const v = pc(total - totalPrev, totalPrev);
      if (v <= -10) add({ id: 'tendencia', nivel: 'alta', area: 'Ventas', titulo: `Las ventas han caído un ${p1(-v)} %`, dato: `${euros(total)} frente a ${euros(totalPrev)} en los ${DIASN} días anteriores`,
        porque: 'Una caída de más del 10 % sostenida casi nunca se arregla sola: suele venir de menos visitas (clientes que no repiten) o de menos ticket.',
        pasos: ['Mira en Informes si baja el número de tickets o el ticket medio.', 'Si bajan los tickets: activa una promoción para el día más flojo y escribe a los clientes que no vienen hace un mes.', 'Si baja el ticket: revisa bebidas, postres y combos.'], ir: '#informes', irTxt: 'Abrir Informes' });
      else if (v >= 10) add({ id: 'tendencia', nivel: 'bien', area: 'Ventas', titulo: `Las ventas suben un ${p1(v)} %`, dato: `${euros(total)} frente a ${euros(totalPrev)} en los ${DIASN} días anteriores`,
        porque: 'Buen momento para fijar lo que está funcionando: apunta qué promo, día o producto lo ha movido y repítelo.', ir: '#informes', irTxt: 'Ver qué ha subido' }); }

    // 2 · Food cost real
    if (baseCon > 0) {
      const d = `${p1(fc)} % de food cost real (${euros(Math.round(gastoCon))} de coste sobre ${euros(Math.round(baseCon))} sin IVA)`;
      if (fc > 33) add({ id: 'fc', nivel: 'alta', area: 'Costes', titulo: 'El coste de producto está por encima de lo sano', dato: d,
        porque: 'En comida rápida de calidad lo habitual es trabajar entre el 28 % y el 32 %. Cada punto por encima se va directo del beneficio.',
        pasos: ['Mira abajo «Se venden mucho y dejan poco»: ahí está casi todo el problema.', 'Revisa raciones (gramajes) de proteína y queso con cocina.', 'Sube 0,30–0,50 € los productos que más salen con peor margen.'], ir: '#escandallos', irTxt: 'Abrir Escandallos' });
      else if (fc > 30) add({ id: 'fc', nivel: 'media', area: 'Costes', titulo: 'El coste de producto está en el límite', dato: d,
        porque: 'El objetivo sano es 30 % o menos. Estás cerca: con un par de ajustes de precio o ración se queda dentro.', ir: '#escandallos', irTxt: 'Abrir Escandallos' });
      else add({ id: 'fc', nivel: 'bien', area: 'Costes', titulo: 'El coste de producto está controlado', dato: d, porque: 'Estás por debajo del 30 %, que es la referencia sana. Vigílalo cuando cambien precios de proveedores.', ir: '#escandallos', irTxt: 'Ver Escandallos' });
    }
    // 3 · Cobertura de costes
    if (lineasV > 0 && pc(sinCoste, lineasV) > 15) { const sin = [...P.values()].filter(p => p.coste == null).sort((a, b) => b.ventas - a.ventas);
      add({ id: 'cobertura', nivel: 'media', area: 'Costes', titulo: `El ${Math.round(pc(sinCoste, lineasV))} % de lo vendido no tiene coste real`, dato: `Los que más pesan: ${lista(sin.map(p => p.nombre), 5)}`,
        porque: 'Sin coste real, el margen del Panel es una estimación. Con los 5 productos que más venden ya se corrige casi todo.', ir: '#escandallos', irTxt: 'Poner costes' }); }

    // 4 · Ingeniería de carta (método Kasavana y Smith): cada producto se compara con los de su categoría.
    //     Popular = vende al menos el 70 % de lo que le tocaría a partes iguales. Rentable = deja más € que la media ponderada.
    const catDe = new Map(); cats.forEach(c => (c.productos || []).forEach(id => { if (!catDe.has(id)) catDe.set(id, c.nombre || 'Carta'); }));
    const conC = [...P.values()].filter(p => p.coste != null && p.uds > 0).map(p => { const precio = p.ventas / p.uds; return { ...p, precio, fcp: pc(p.coste, precio / 1.1), margen: precio / 1.1 - p.coste, cat: catDe.get(p.id) || 'Carta' }; });
    if (conC.length >= 6) {
      const grupos = {}; conC.forEach(p => (grupos[p.cat] = grupos[p.cat] || []).push(p));
      const resto = []; Object.keys(grupos).forEach(c => { if (grupos[c].length < 3) { resto.push(...grupos[c]); delete grupos[c]; } });
      const clasifica = (g, ref, nombre) => { const tu = sum(ref, p => p.uds), umbral = 0.7 * tu / ref.length, media = sum(ref, p => p.margen * p.uds) / tu;
        g.forEach(p => { p.pop = p.uds >= umbral; p.alto = p.margen >= media; p.mediaCat = media; p.grupo = nombre; }); };
      Object.keys(grupos).forEach(c => clasifica(grupos[c], grupos[c], c));
      if (resto.length) clasifica(resto, resto.length >= 3 ? resto : conC, 'la carta');
      const margenTotal = sum(conC, p => p.margen * p.uds);
      const caballos = conC.filter(p => p.pop && !p.alto).sort((a, b) => b.uds * (b.mediaCat - b.margen) - a.uds * (a.mediaCat - a.margen));
      const joyas = conC.filter(p => !p.pop && p.alto).sort((a, b) => b.margen - a.margen);
      const estrellas = conC.filter(p => p.pop && p.alto).sort((a, b) => b.uds * b.margen - a.uds * a.margen);
      const perros = conC.filter(p => !p.pop && !p.alto).sort((a, b) => a.uds * a.margen - b.uds * b.margen);
      if (caballos.length) { const top = caballos.slice(0, 3), extra = sum(top, p => p.uds * 50 / 1.1);
        add({ id: 'caballos', nivel: top.some(p => p.fcp > 33) ? 'media' : 'idea', area: 'Carta', titulo: 'Se venden mucho y dejan poco',
          dato: top.map(p => `${esc(p.nombre)} (${p.uds} uds, deja ${euros(Math.round(p.margen))} frente a ${euros(Math.round(p.mediaCat))} de media en ${esc(p.grupo)})`).join(' · '),
          porque: `Cada uno se compara con los de su misma categoría y por lo que deja en euros, no en porcentaje: el alquiler se paga con euros. Subir 0,50 € a estos ${top.length} habría dejado unos ${euros(Math.round(extra))} más en este periodo, casi sin perder ventas porque el cliente ya los elige.`,
          pasos: ['Sube 0,30–0,50 € o ajusta la ración del ingrediente más caro.', 'Otra vía: véndelos en combo con bebida, que tiene mucho margen.', 'No los escondas: traen gente. Sólo hay que hacer que dejen más.'], ir: '#carta', irTxt: 'Abrir Carta' }); }
      if (joyas.length) add({ id: 'joyas', nivel: 'idea', area: 'Carta', titulo: 'Dejan mucho margen y se piden poco', dato: joyas.slice(0, 3).map(p => `${esc(p.nombre)} (${euros(Math.round(p.margen))} de margen, ${p.uds} uds)`).join(' · '),
        porque: 'Dejan más euros que la media de su categoría pero el cliente no los ve. Lo que funciona: ponerlos arriba en su categoría, con buena foto, y que el equipo los recomiende.',
        pasos: ['Súbelos al principio de su categoría y revisa la foto y el nombre.', 'Mételos en la promoción del día flojo o en las promos de delivery: aguantan el descuento.'], ir: '#carta', irTxt: 'Ordenar la carta' });
      if (perros.length >= 2) add({ id: 'perros', nivel: 'idea', area: 'Carta', titulo: 'Ni se piden ni dejan margen', dato: perros.slice(0, 4).map(p => `${esc(p.nombre)} (${p.uds} uds, ${euros(Math.round(p.margen))} de margen)`).join(' · '),
        porque: 'Venden menos que los de su categoría y además dejan menos euros. Ocupan sitio en la carta, en la cámara y en la cabeza del cliente.',
        pasos: ['Si comparten ingredientes con otros platos: sube el precio o cambia la receta.', 'Si necesitan un ingrediente sólo para ellos: ocúltalos un mes y mira si alguien los echa de menos.'], ir: '#carta', irTxt: 'Abrir Carta' });
      if (estrellas.length) { const t3 = estrellas.slice(0, 3), parte = margenTotal > 0 ? pc(sum(t3, p => p.margen * p.uds), margenTotal) : 0;
        add({ id: 'estrellas', nivel: 'bien', area: 'Carta', titulo: 'Tus productos estrella', dato: lista(estrellas.map(p => `${p.nombre} (${p.uds} uds)`), 4),
          porque: `Se venden más que los de su categoría y dejan más euros. ${t3.length > 1 ? `Los ${t3.length} primeros` : 'El primero'} deja${t3.length > 1 ? 'n' : ''} ${euros(Math.round(sum(t3, p => p.margen * p.uds)))} de margen, el ${Math.round(parte)} % de todo lo que deja la carta con coste. No los toques: que no se agoten nunca y que salgan siempre igual.`, ir: '#informes', irTxt: 'Ver productos' }); }
    }
    // 5 · Productos que no se venden
    if (conLineas >= 40) { const vendidos = new Set([...P.values()].map(p => p.id)); const muertos = prodsCarta.filter(p => !p.oculto && !vendidos.has(p.id) && !bebidas.has(p.id));
      if (muertos.length >= 3) add({ id: 'muertos', nivel: 'idea', area: 'Carta', titulo: `${muertos.length} productos no se han vendido ni una vez`, dato: lista(muertos.map(p => p.nombre), 6),
        porque: 'Una carta más corta se elige más rápido, da menos merma y hace más fácil la cocina. Lo que no sale en un mes, normalmente sobra.',
        pasos: ['Ocúltalos en Carta (no se borran) y mira si alguien los echa de menos.'], ir: '#carta', irTxt: 'Abrir Carta' }); }

    // 6 · Bebidas y postres
    if (conLineas >= 20 && bebidas.size) { const a = pc(conBebida, conLineas);
      if (a < 60) add({ id: 'bebidas', nivel: 'media', area: 'Ticket medio', titulo: `Sólo ${Math.round(a)} de cada 100 tickets llevan bebida`, dato: `${conBebida} de ${conLineas} tickets con bebida`,
        porque: `Lo normal en un local como el tuyo es que 7 u 8 de cada 10 lleven bebida, y es lo que más margen deja. Llegar al 70 % serían unas ${Math.round((70 - a) / 100 * conLineas)} bebidas más en este periodo.`,
        pasos: ['Que en caja y en sala se pregunte siempre «¿y de beber?».', 'Ofrece el combo (burrito + bebida) como opción por defecto en la web.'], ir: '#carta', irTxt: 'Revisar combos' });
      else if (a >= 70) add({ id: 'bebidas', nivel: 'bien', area: 'Ticket medio', titulo: `${Math.round(a)} de cada 100 tickets llevan bebida`, dato: `${conBebida} de ${conLineas} tickets`, porque: 'Estás en la referencia buena (70 % o más). Mantén la costumbre de ofrecerla siempre.' }); }
    if (conLineas >= 20 && postres.size && pc(conPostre, conLineas) < 8) add({ id: 'postres', nivel: 'idea', area: 'Ticket medio', titulo: `Sólo ${p1(pc(conPostre, conLineas))} % de los tickets llevan postre`, dato: `${conPostre} de ${conLineas} tickets`,
      porque: 'Con 1 de cada 10 mesas pidiendo postre el ticket medio sube sin más clientes. Funciona enseñarlo (vitrina o foto) y ofrecerlo al retirar los platos.', ir: '#carta', irTxt: 'Ver postres' });
    if (tmPrev > 0 && tm > 0 && pc(tm - tmPrev, tmPrev) <= -5) add({ id: 'ticket', nivel: 'media', area: 'Ticket medio', titulo: `El ticket medio baja un ${p1(-pc(tm - tmPrev, tmPrev))} %`, dato: `${euros(Math.round(tm))} ahora frente a ${euros(Math.round(tmPrev))} antes`,
      porque: 'Cuando baja el ticket suele ser por menos bebidas y extras, o por demasiada venta en promoción.', pasos: ['Revisa cuánto pesan las promociones en la venta.', 'Refuerza la venta de bebida, extra de guacamole/queso y postre.'], ir: '#informes', irTxt: 'Abrir Informes' });

    // 7 · Días y horas
    const dias = Object.keys(porDia).map(w => ({ w: +w, media: porDia[w] / Math.max(1, fechasDia[w].size) }));
    if (dias.length >= 5) { const med = dias.reduce((s, x) => s + x.media, 0) / dias.length; const flojo = dias.slice().sort((a, b) => a.media - b.media)[0], fuerte = dias.slice().sort((a, b) => b.media - a.media)[0];
      if (flojo.media < med * 0.6) add({ id: 'dia-flojo', nivel: 'idea', area: 'Ventas', titulo: `El ${DIAS[flojo.w]} es tu día más flojo`, dato: `${euros(Math.round(flojo.media))} de media, frente a ${euros(Math.round(fuerte.media))} los ${DIAS[fuerte.w]}`,
        porque: 'Los costes fijos (alquiler, personal mínimo) son los mismos ese día. Una promoción sólo para ese día llena sin regalar margen el resto de la semana.',
        pasos: [`Crea una promoción sólo para los ${DIAS[flojo.w]} (2x1 en un producto de buen margen, o bebida gratis con el combo).`, 'Anúnciala en redes el día antes.'], ir: '#promos', irTxt: 'Crear promoción' }); }
    // Mismo día de la semana frente al periodo anterior (sala y web; hoy no cuenta porque el día no ha terminado)
    { const hoy = iso(new Date()); const wd = a => { const m = {}; a.forEach(x => { const dt = new Date(x.fecha), k = iso(dt); if (k === hoy) return; const o = m[dt.getDay()] = m[dt.getDay()] || { v: 0, f: new Set() }; o.v += x.total || 0; o.f.add(k); }); return m; };
      const A = wd(D.ts.concat(D.im)), B = wd(D.tsPrev.concat(D.imPrev));
      const caidas = Object.keys(A).filter(w => B[w] && A[w].f.size >= 3 && B[w].f.size >= 3).map(w => { const a = A[w].v / A[w].f.size, b = B[w].v / B[w].f.size; return { w: +w, a, b, v: pc(a - b, b) }; }).filter(x => x.b > 0 && x.v <= -20).sort((x, y) => (x.a - x.b) - (y.a - y.b));
      if (caidas.length) { const c = caidas[0];
        add({ id: 'dia-cae', nivel: 'media', area: 'Ventas', titulo: `Los ${DIAS[c.w]} venden un ${Math.round(-c.v)} % menos que antes`, dato: `${euros(Math.round(c.a))} de media por ${DIAS[c.w]}, frente a ${euros(Math.round(c.b))} en los ${DIASN} días anteriores${caidas.length > 1 ? ` · también caen: ${caidas.slice(1, 3).map(x => DIAS[x.w]).join(' y ')}` : ''}`,
          porque: 'Se compara cada día sólo con su mismo día de la semana, que es la comparación justa (un martes nunca se parece a un sábado). Cuando cae un día concreto suele haber una causa concreta: un cambio de horario o de turno, una promoción que se quitó, o un competidor con oferta ese día.',
          pasos: [`Mira qué cambió los ${DIAS[c.w]}: horario, equipo, promoción o eventos de la zona.`, 'Compara en Informes si ese día bajan los tickets o el ticket medio.'], ir: '#analisis', irTxt: 'Ver día a día' }); } }
    const horas = Object.entries(porHora).sort((a, b) => b[1] - a[1]);
    if (horas.length >= 4 && ventas > 0) { const top2 = horas.slice(0, 2); const conc = pc(top2[0][1] + top2[1][1], ventas);
      if (conc > 45) add({ id: 'horas', nivel: 'idea', area: 'Operativa', titulo: `Casi la mitad de la venta se hace en 2 horas`, dato: `${Math.round(conc)} % entre las ${top2.map(x => x[0] + ':00').sort().join(' y las ')}`,
        porque: 'En esas horas no se puede fallar: es donde se pierden ventas por cola. Y el resto del día hay hueco para llenar.',
        pasos: ['Deja todo preparado (mise en place) antes de la hora punta y refuerza con una persona.', 'Prueba una oferta de tarde o merienda-cena para las horas valle.'], ir: '#informes', irTxt: 'Ver horas' }); }

    // 8 · Delivery
    if (dv.ventas > 0) {
      const dep = pc(dv.ventas, total);
      const netoPct = dv.netoDe ? pc(dv.neto, dv.netoDe) : null;
      if (dep > 40) add({ id: 'dependencia', nivel: 'media', area: 'Delivery', titulo: `El ${Math.round(dep)} % de la venta viene de Uber y Glovo`, dato: `${euros(dv.ventas)} de delivery sobre ${euros(total)}${netoPct ? ` · te queda el ${Math.round(netoPct)} % después de comisiones` : ''}`,
        porque: 'Las plataformas se quedan en torno a un 30 %. Cada pedido que pases a tu web o a recoger te deja casi el doble de margen.',
        pasos: ['Empuja la recogida en tu web: QR en el local, en redes y en la ficha de Google.', 'Ofrece algo sólo en tu web (un extra o un postre de regalo en la primera compra).'], ir: '#delivery', irTxt: 'Abrir Delivery' });
      // Comisión efectiva: lo que de verdad se queda la plataforma (comisión + promociones que pagas tú + anuncios + reembolsos)
      [['uber', 'Uber Eats'], ['glovo', 'Glovo']].forEach(([pl, nom]) => {
        const rs = D.deliv.filter(r => r.plataforma === pl && r.neto != null && r.ventas > 0); const v = sum(rs, r => r.ventas), n = sum(rs, r => r.neto);
        if (v < 20000) return;
        // En Glovo el neto del portal no descuenta la comisión (llega en factura aparte): se suma la de ajustes si no viene.
        const car = AJ && AJ.glovo && AJ.glovo.sin_comision, enCar = r => car && r.fecha >= car.desde && r.fecha <= car.hasta;   // periodo de Glovo sin comisión
        const sinCom = pl === 'glovo' && !rs.some(r => r.comision != null); const ef = pc(v - n, v) + (sinCom ? (AJ && AJ.glovo ? AJ.glovo.comision_pct : 30) * pc(sum(rs.filter(r => !enCar(r)), r => r.ventas), v) / 100 : 0), queda = 100 - ef - (baseCon ? fc : 30);
        const d = `${euros(Math.round((v * ef) / 100))} de ${euros(v)} vendidos${sinCom ? ' (comisión de Glovo estimada con Ajustes: llega en factura)' : ''} · de cada 100 € te quedan unos ${Math.round(queda)} € después de plataforma y producto${baseCon ? '' : ' (producto estimado al 30 %)'}`;
        if (ef > 35) add({ id: 'comision-' + pl, nivel: ef > 40 ? 'alta' : 'media', area: 'Delivery', titulo: `${nom} se queda el ${p1(ef)} % de cada pedido`, dato: d,
          porque: 'Es la comisión efectiva: la comisión del contrato (en torno al 30 %) más las promociones que pagas tú, los anuncios y los reembolsos. Todo lo que pasa del 30–35 % son promos y anuncios, y eso sí lo decides tú.',
          pasos: [`Mira en ${nom} qué promociones están activas y cuánto han costado en el periodo.`, 'Deja las promociones sólo en productos con buen margen (mira «Dejan mucho margen y se piden poco»).', 'Si pagas anuncios, comprueba que traen pedidos nuevos y no clientes que ya te pedían.', 'Valora un precio algo más alto en la plataforma que en el local para cubrir la comisión.'], ir: '#analisis', irTxt: 'Ver qué deja cada canal' });
        else if (ef <= 32) add({ id: 'comision-' + pl, nivel: 'bien', area: 'Delivery', titulo: `${nom}: comisión efectiva del ${p1(ef)} %`, dato: d, porque: 'Estás cerca de la comisión de contrato: las promociones y anuncios no se están comiendo el margen.', ir: '#analisis', irTxt: 'Ver qué deja cada canal' });
      });
      if (ventasT > 0 && pc(web, total) < 5) add({ id: 'web', nivel: 'idea', area: 'Canal propio', titulo: 'Tu web de pedidos casi no se usa', dato: `${euros(web)} por la web (${p1(pc(web, total))} % del total)`,
        porque: 'Es el canal sin comisión. Los locales que lo mueven lo hacen con QR visible, enlace en Google e Instagram y una ventaja clara por pedir ahí.', pasos: ['Imprime el QR para pedir (está en Carta) y ponlo en caja y en las bolsas de recogida.', 'Pon el enlace en la ficha de Google y en la bio de Instagram.'], ir: '#carta', irTxt: 'Sacar QR para pedir' });
      if (dv.pedidos >= 20 && pc(dv.malos, dv.pedidos) > 4) add({ id: 'incidencias', nivel: 'alta', area: 'Delivery', titulo: `${p1(pc(dv.malos, dv.pedidos))} % de pedidos de delivery con problema`, dato: `${dv.malos} cancelados o con error de ${dv.pedidos} pedidos`,
        porque: 'Por encima del 3–4 % las plataformas bajan tu posición en la app y te cobran reembolsos. Casi siempre es falta de producto sin marcar agotado, o pedidos incompletos.',
        pasos: ['Marca agotado en la plataforma en cuanto falte algo.', 'Repasa cada bolsa contra el ticket antes de cerrarla.'], ir: '#delivery', irTxt: 'Ver incidencias' });
      const u = val('uber', 'estrellas'), g = val('glovo', 'porcentaje');
      if (u != null && u < 4.5) add({ id: 'nota-uber', nivel: 'media', area: 'Delivery', titulo: `Uber Eats: ${p1(u)} estrellas`, dato: 'Media del periodo', porque: 'Por debajo de 4,5 la app te enseña menos. Lo que más sube la nota: pedidos completos, comida caliente y tiempos cortos.', ir: '#resenas', irTxt: 'Ver reseñas' });
      if (g != null && g < 90) add({ id: 'nota-glovo', nivel: 'media', area: 'Delivery', titulo: `Glovo: ${Math.round(g)} % de satisfacción`, dato: 'Media del periodo', porque: 'La referencia buena en Glovo es 90 % o más. Revisa qué productos reciben quejas y cómo viajan.', ir: '#resenas', irTxt: 'Ver reseñas' });
      const menor = dv.uber < dv.glovo ? ['Uber Eats', dv.uber, 'Glovo', dv.glovo] : ['Glovo', dv.glovo, 'Uber Eats', dv.uber];
      if (pc(menor[1], dv.ventas) < 20 && dv.ventas > 30000) add({ id: 'plataforma-floja', nivel: 'idea', area: 'Delivery', titulo: `${menor[0]} vende muy poco frente a ${menor[2]}`, dato: `${euros(menor[1])} frente a ${euros(menor[3])}`,
        porque: 'Mismo local y misma comida: la diferencia suele estar en las fotos, el horario abierto en la app o las promociones activas.', pasos: [`Compara en ${menor[0]} el horario, las fotos y si hay alguna oferta activa.`], ir: '#delivery', irTxt: 'Abrir Delivery' });
    }

    // 8b · Uber y Glovo: lo que sólo dan por mes (anuncios, repetición, embudo, operación, promociones)
    if (D.mes) reglasMes(D, add, fc, baseCon);

    // 9 · Google
    if (D.ficha && D.ficha.nota) { const n = +D.ficha.nota;
      if (n < 4.4) add({ id: 'google', nivel: 'media', area: 'Reputación', titulo: `Google: ${p1(n)} estrellas`, dato: `${D.ficha.total || 0} reseñas`, porque: 'La mayoría de la gente descarta un restaurante por debajo de 4,4–4,5. Sube pidiendo reseña a los clientes contentos en el momento (QR en el ticket).', ir: '#resenas', irTxt: 'Abrir Reseñas' });
      else add({ id: 'google', nivel: 'bien', area: 'Reputación', titulo: `Google: ${p1(n)} estrellas`, dato: `${D.ficha.total || 0} reseñas`, porque: 'Buena nota. Sigue pidiendo reseñas: lo reciente pesa más que lo antiguo.', ir: '#resenas', irTxt: 'Ver Reseñas' }); }
    const malas = D.gres.filter(r => !r.respondida && r.nota <= 3 && r.fecha && r.fecha >= iso(D.d));
    if (malas.length) add({ id: 'malas', nivel: 'alta', area: 'Reputación', titulo: `${malas.length} reseña${malas.length > 1 ? 's' : ''} mala${malas.length > 1 ? 's' : ''} sin responder en Google`, dato: 'De 1 a 3 estrellas, en este periodo',
      porque: 'Quien lee reseñas mira sobre todo cómo respondes a las malas. Responder en 24–48 h, sin discutir y ofreciendo solución, recupera clientes.', ir: '#resenas', irTxt: 'Responder' });

    // 10 · Reservas
    const pend = D.proximas.filter(r => r.estado === 'pendiente');
    if (pend.length) add({ id: 'reservas-pend', nivel: 'alta', area: 'Reservas', titulo: `${pend.length} reserva${pend.length > 1 ? 's' : ''} sin confirmar`, dato: pend.slice(0, 3).map(r => `${esc(r.nombre || '')} (${new Date(r.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })})`).join(' · '),
      porque: 'El cliente recibe el email de confirmación cuando la confirmas. Una reserva sin respuesta suele acabar en otro restaurante.', ir: '#reservas', irTxt: 'Confirmar' });
    const pasadas = D.reservas.filter(r => ['sentada', 'no_show'].includes(r.estado)); const ns = pasadas.filter(r => r.estado === 'no_show').length;
    if (pasadas.length >= 10 && pc(ns, pasadas.length) > 10) add({ id: 'no-show', nivel: 'media', area: 'Reservas', titulo: `${Math.round(pc(ns, pasadas.length))} % de las reservas no se presentan`, dato: `${ns} de ${pasadas.length}`,
      porque: 'Lo normal es estar por debajo del 5–10 %. Lo que más lo baja es llamar o escribir el mismo día a las mesas grandes.', ir: '#reservas', irTxt: 'Abrir Reservas' });

    if (total) ideasGenerales(add, {});

    // Nota del local
    const alta = R.filter(r => r.nivel === 'alta').length, media = R.filter(r => r.nivel === 'media').length;
    const nota = total ? Math.max(0, 100 - alta * 14 - media * 6) : null;
    const ORD = { alta: 0, media: 1, idea: 2, bien: 3 };
    R.sort((a, b) => ORD[a.nivel] - ORD[b.nivel]);
    return { recs: R, nota, k: { total, totalPrev, ventas, dv: dv.ventas, tm, nT, fc: baseCon ? fc : null, bebida: conLineas >= 20 && bebidas.size ? pc(conBebida, conLineas) : null, dep: total ? pc(dv.ventas, total) : null } };
  }

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function reglasMes(D, add, fc, baseCon) {
    const M = D.mes, g = M.glovo, u = M.uber, nm = MESES[+M.mes.slice(5, 7) - 1];
    const food = (baseCon ? fc : AJ.coste_pct_sin_detalle) / 100;
    const margen = p => (1 - food) / 1.1 - (AJ[p] || AJ.glovo).comision_pct / 100 - ((AJ[p] || AJ.glovo).envase_eur || 0) / 26;   // lo que queda de cada € vendido
    // Anuncios de Glovo: retorno frente al mínimo para no perder
    if (g && g.anuncios && g.anuncios.coste) { const a = g.anuncios, m = margen('glovo'), min = m > 0 ? 1 / m : null, res = a.ventas * m - a.coste;
      const dato = `${euros(Math.round(a.coste * 100))} en anuncios → ${euros(Math.round(a.ventas * 100))} en ${a.pedidos} pedidos (retorno ${p1(a.roas)}x; el mínimo para no perder con vuestro margen es ${min ? p1(min) + 'x' : '—'}) · el ${a.pct_ventas_por_anuncios} % de lo vendido en Glovo vino por anuncio`;
      if (min && a.roas < min) add({ id: 'ads-glovo', nivel: a.roas < min * 0.75 ? 'alta' : 'media', area: 'Delivery · anuncios', titulo: `Los anuncios de Glovo pierden unos ${euros(Math.round(-res * 100))} al mes`, dato,
        porque: `De cada euro vendido en Glovo os quedan unos ${Math.round(m * 100)} céntimos después de comisión, producto y envase. Para que un anuncio no pierda, cada euro gastado tiene que traer al menos ${p1(min)} € de venta (1 ÷ ${p1(m)}). Y eso contando que todos esos pedidos son nuevos: en la práctica una parte habría llegado igual (lo que en marketing se llama incrementalidad), así que el retorno real es menor.`,
        pasos: ['Baja el presupuesto diario a la mitad dos semanas y mira si las ventas totales de Glovo caen de verdad (es la prueba más barata de incrementalidad).', 'Deja los anuncios sólo en las franjas fuertes (viernes a domingo, cenas), donde la conversión es mayor.', 'Cambia «posicionamiento inteligente» por anuncios de palabras clave (burrito, mexicano): captan gente que ya quiere comprar.', 'No subas el presupuesto aunque Glovo diga que está «por debajo del recomendado»: lo recomienda quien cobra el anuncio.'], ir: '#delivery', irTxt: 'Ver anuncios' });
      else if (min) add({ id: 'ads-glovo', nivel: 'bien', area: 'Delivery · anuncios', titulo: `Los anuncios de Glovo dejan dinero (${p1(a.roas)}x)`, dato,
        porque: `Superan el mínimo de ${p1(min)}x que marca vuestro margen. Aun así, una parte de esos pedidos habría llegado sin anuncio: vigila que las ventas totales suban al subir el gasto.`, ir: '#delivery', irTxt: 'Ver anuncios' }); }
    // Repetición: % de clientes nuevos
    const cu = u && u.clientes_30d, cg = g && g.clientes;
    const nu = (cu ? cu.nuevos : 0) + (cg ? cg.nuevos : 0), tot = (cu ? cu.total : 0) + (cg ? cg.nuevos + cg.recurrentes : 0);
    if (tot >= 40) { const pn = nu * 100 / tot;
      if (pn > 60) add({ id: 'repeticion', nivel: 'media', area: 'Delivery · clientes', titulo: `${Math.round(pn)} de cada 100 clientes de delivery son nuevos: repiten pocos`, dato: `Uber ${cu ? Math.round(cu.nuevos * 100 / cu.total) + ' % nuevos' : '—'} · Glovo ${cg ? Math.round(cg.pct_nuevos) + ' % nuevos' : '—'} (${nm})`,
        porque: 'Captar un cliente nuevo cuesta varias veces más que hacer volver a uno que ya os conoce, y los trabajos clásicos de Reichheld (Bain) encontraron que retener un poco más sube mucho el beneficio, aunque los midió en banca, seguros y talleres, no en restaurantes. Si la mayoría prueba y no vuelve, el problema suele estar en la experiencia: cómo llega el pedido (temperatura, presentación), el tiempo o el precio percibido.',
        pasos: ['Activa en Uber la «recompensa por volver a pedir» (p. ej. 6–8 € a partir de 25 €, válida 7 días): sólo la paga quien repite.', 'Mete en cada bolsa una tarjeta con QR a vuestra web y una ventaja para el siguiente pedido (sin comisión).', 'Revisa las quejas de producto en Uber y Glovo: lo que falla en el primer pedido es lo que impide el segundo.'], ir: '#delivery', irTxt: 'Ver clientes' });
      else if (pn < 40) add({ id: 'repeticion', nivel: 'bien', area: 'Delivery · clientes', titulo: `Clientela fiel: ${Math.round(100 - pn)} % de los pedidos son de gente que repite`, dato: `${nm}`, porque: 'Buena señal de producto y servicio. El siguiente paso es pasar a esos clientes fieles a vuestro canal propio, sin comisión.' }); }
    // Embudo: carta → pedido (Glovo, por local) frente a los demás locales
    if (g && g.embudo && M.glovoGen !== undefined) { const otros = (MENSUAL || []).filter(r => r.mes === M.mes && r.plataforma === 'glovo' && r.local !== 'general' && r.local !== D.local && r.datos.embudo).map(r => r.datos.embudo);
      const conv = g.embudo.conv_menu_pct, ref = otros.length ? otros.reduce((s, e) => s + e.pedidos, 0) * 100 / Math.max(1, otros.reduce((s, e) => s + e.vistas_menu, 0)) : null;
      if (ref && conv < ref * 0.85) add({ id: 'embudo-glovo', nivel: 'media', area: 'Delivery · carta', titulo: `En Glovo sólo pide el ${p1(conv)} % de quien abre vuestra carta`, dato: `${g.embudo.pedidos} pedidos de ${g.embudo.vistas_menu} visitas a la carta; en los otros locales, el ${p1(ref)} %`,
        porque: 'Mismo producto y misma marca: si aquí convierte menos, suele ser la carta de la app (fotos, orden, nombres), el tiempo de entrega que se muestra o el gasto de envío. En cartas de delivery, los platos con buena foto y descripción concreta suelen pedirse más: es lo más barato de probar, cambiando sólo este local.',
        pasos: ['Compara la carta de Glovo de este local con la del local que mejor convierte: mismas fotos, mismo orden, mismos combos arriba.', 'Pon arriba de todo los 3 más vendidos con foto y una línea de descripción que dé hambre.', 'Revisa el radio y el tiempo de entrega que muestra la app a esa hora.'], ir: '#delivery', irTxt: 'Ver embudo' }); }
    // Operación Glovo: comida lista a tiempo, tienda no disponible, reclamaciones
    const op = g && g.operaciones;
    if (op) {
      if (op.comida_lista_a_tiempo_pct != null && op.comida_lista_a_tiempo_pct < 75) add({ id: 'lista-tiempo', nivel: 'media', area: 'Delivery · operación', titulo: `Sólo el ${Math.round(op.comida_lista_a_tiempo_pct)} % de los pedidos de Glovo están listos cuando llega el repartidor`, dato: `Preparación media ${op.preparacion_min} min · ${nm}`,
        porque: 'Cuando el repartidor espera, la app lo nota: baja vuestra posición, sube la cancelación y la comida llega más fría (y eso sale en las reseñas). Es de lo más barato de arreglar porque no cuesta dinero, sólo orden.',
        pasos: ['Ajusta en la tablet el tiempo de preparación real en hora punta (mejor decir 18 min y cumplir que decir 12 y fallar).', 'Prioriza en cocina los pedidos de delivery que ya tienen repartidor asignado.', 'Ten montada la mise en place 30 min antes del pico (mira el mapa de horas en Delivery).'], ir: '#delivery', irTxt: 'Ver operación' });
      const hm = String(op.tiempo_no_disponible || '').match(/(\d+)h\s*(\d+)?/); const horasNo = hm ? +hm[1] + (+hm[2] || 0) / 60 : 0;
      if (horasNo >= 5 && g.ventas && g.pedidos) { const perdido = g.ventas / (30 * 9) * horasNo;
        add({ id: 'no-disponible', nivel: 'media', area: 'Delivery · operación', titulo: `Glovo os vio cerrados ${op.tiempo_no_disponible} en ${nm}`, dato: `A vuestra venta media por hora, son unos ${euros(Math.round(perdido * 100))} que no entraron`,
          porque: 'Cada rato en pausa (tablet apagada, sin conexión, pausa por saturación) os saca de la app justo cuando la gente busca. Además, el algoritmo baja a los locales que se pausan a menudo.',
          pasos: ['Que la tablet esté siempre enchufada y con Wi-Fi fijo, y que el cierre de turno no la apague antes de hora.', 'Si se pausa por saturación, mejor subir el tiempo de preparación que cerrar.'], ir: '#delivery', irTxt: 'Ver operación' }); }
      if (op.reclamaciones_pct != null && op.reclamaciones_pct > 2) add({ id: 'reclamaciones-glovo', nivel: 'alta', area: 'Delivery · calidad', titulo: `${p1(op.reclamaciones_pct)} % de pedidos de Glovo con reclamación`, dato: `${nm} · la referencia sana es menos del 1 %`,
        porque: 'Cada reclamación es un reembolso que pagáis vosotros y una nota peor. La mayoría son cosas que faltan o salsas/extras olvidados: se arregla con un control final, como las listas de verificación de los quirófanos (Atul Gawande, «El efecto checklist»).',
        pasos: ['Lista de 4 puntos pegada donde se cierra la bolsa: principal, extras, salsas, bebida.', 'Sella la bolsa sólo cuando se ha revisado contra el ticket.'], ir: '#delivery', irTxt: 'Ver operación' });
    }
    // Uber: errores por local
    if (u && u.errores && u.errores.pct > 1.5) add({ id: 'errores-uber', nivel: 'media', area: 'Delivery · calidad', titulo: `${p1(u.errores.pct)} % de pedidos de Uber con error`, dato: `${u.errores.pedidos} pedidos en ${nm} · lo más repetido: ${esc(u.errores.principal || '')} · ${euros(Math.round((u.errores.contracargo_eur || 0) * 100))} devueltos`,
      porque: 'Uber baja en el listado a los locales con más errores y os cobra el contracargo. Casi siempre es lo mismo: un artículo que falta.', pasos: ['Control final de bolsa contra el ticket (4 puntos).', 'Marca agotado en la app en cuanto falte algo.'], ir: '#delivery', irTxt: 'Ver errores' });
    // Uber: margen real del mes
    if (u && u.ventas && u.neto) { const qu = u.neto * 100 / u.ventas;
      add({ id: 'neto-uber', nivel: qu < 55 ? 'media' : 'bien', area: 'Delivery · margen', titulo: `En Uber os quedan ${Math.round(qu)} € de cada 100 vendidos`, dato: `${nm}: ${euros(Math.round(u.ventas * 100))} vendidos → ${euros(Math.round(u.neto * 100))} cobrados · tasa Uber ${p1(u.pct_tasas)} % · promociones ${p1(u.pct_marketing)} %`,
        porque: `Y de esos ${Math.round(qu)} € aún hay que pagar el producto (unos ${Math.round(food * 100 / 1.1)} €) y el envase. Si las promociones pasan del 10 % de la venta, se están comiendo más margen que lo que traen.`,
        pasos: qu < 55 ? ['Reduce las promociones a productos con mucho margen (patatas, nachos, bebidas), no a burritos de proteína cara.', 'Valora subir 0,50–1 € los precios en Uber respecto a sala: el cliente de delivery es menos sensible al precio que al tiempo y la comodidad.'] : null, ir: '#delivery', irTxt: 'Ver mes' }); }
    // Promoción activa de Glovo: cuánto hay que vender de más para que compense
    const pr = g && g.promo_activa && String(g.promo_activa).match(/(\d+)\s*%/);
    if (pr) { const d = +pr[1] / 100, m = margen('glovo'), dd = d / 1.1; const necesita = m > dd ? dd / (m - dd) : null;
      if (necesita != null) add({ id: 'promo-glovo', nivel: d >= 0.2 ? 'media' : 'idea', area: 'Delivery · promociones', titulo: `El ${pr[1]} % de descuento en Glovo necesita vender un ${Math.round(necesita * 100)} % más para compensar`, dato: `Promoción activa: ${esc(g.promo_activa)}`,
        porque: `Cuenta sencilla de margen: si de cada euro os quedan unos ${Math.round(m * 100)} céntimos y regaláis ${Math.round(dd * 100)}, cada venta con descuento deja ${Math.round((m - dd) * 100)}. Para ganar lo mismo que sin promo hay que vender ${p1(1 + necesita)} veces más de esos productos. Los descuentos grandes atraen sobre todo a «cazadores de ofertas», que repiten poco cuando se quita la promo.`,
        pasos: ['Pon el descuento sólo en productos con mucho margen y deja fuera los de proteína cara.', 'Mejor un «gratis» (patatas o bebida gratis desde 20 €) que un % sobre todo: el cliente lo valora más y os cuesta el coste, no el precio.', 'Ponle fecha de fin y compara ventas y clientes nuevos antes y después.'], ir: '#delivery', irTxt: 'Ver promociones' }); }
  }
  // Ideas de carta y precio que no dependen del local (psicología de precios e ingeniería de menús)
  function ideasGenerales(add, k) {
    add({ id: 'precio-psico', nivel: 'idea', area: 'Carta · precio', titulo: 'Tres trucos de precio que funcionan en cartas', dato: 'Ancla, señuelo y precio sin símbolo',
      porque: 'Anclaje: el primer precio que se ve en una categoría sirve de referencia, así que un burrito «premium» arriba hace que los demás parezcan razonables. Señuelo: entre dos opciones, una tercera algo peor empuja a la que quieres vender (un combo «grande» que hace atractivo el mediano). Y en carta impresa, quitar el «€» y los ceros (11,5 en vez de 11,50 €) puede hacer gastar algo más: en el estudio de Cornell (un restaurante, 201 clientes) fue alrededor de un 8 %.',
      pasos: ['Pon arriba de cada categoría el producto más caro (o un combo grande).', 'Diseña los combos en tres tamaños: el del medio es el que quieres vender.', 'En la carta de sala, precios sin «€» y alineados con el texto, no en columna (la columna invita a comparar precios).'], ir: '#carta', irTxt: 'Abrir Carta' });
    const m = new Date().getMonth(), d = new Date().getDate();
    if (m === 11) add({ id: 'diciembre', nivel: 'idea', area: 'Calendario', titulo: 'Diciembre: los días que más se piden a domicilio', dato: 'Puente de la Constitución, partidos, Nochebuena (tarde), Nochevieja (comida) y el día de Reyes',
      porque: 'En diciembre el delivery tiene picos muy concretos: noches de partido (derbi y Champions), días de lluvia, cenas de amigos de última hora y el 1 de enero (mucha gente no quiere cocinar). Las comidas de empresa llenan la sala a mediodía. Planificar personal y producto para esos días evita roturas de stock y esperas.',
      pasos: ['Mira el calendario del Betis y del Sevilla y refuerza la cocina 1 h antes del partido.', 'Si llueve, sube el tiempo de preparación en las apps antes de saturaros.', 'El 2x1 navideño de Uber va del 10/12 al 2/1: si lo tenéis activo, déjalo sólo en productos de mucho margen.'], ir: '#delivery', irTxt: 'Ver mapa de horas' });
  }

  /* ══ Pintar ══ */
  const NIV = { alta: ['Urgente', 'rojo'], media: ['Mejorar', 'ambar'], idea: ['Idea', 'azul'], bien: ['Va bien', 'verde'] };
  const anillo = n => n == null ? '<div class="rc-anillo vacio"><b>—</b></div>'
    : `<div class="rc-anillo ${n >= 80 ? 'bien' : n >= 60 ? 'ojo' : 'mal'}" style="--v:${n}"><b>${n}</b><small>de 100</small></div>`;
  const ICONOS = { Ventas: 'grafica', 'Ticket medio': 'ticket', Costes: 'euro', Carta: 'carta', Delivery: 'moto', Reputación: 'estrella', Reservas: 'dia', Calendario: 'dia', 'Canal propio': 'web', Operativa: 'ajuste', Datos: 'grafica' };
  const areaBase = a => String(a || '').split(' · ')[0];
  const icono = a => window.OP.ico(ICONOS[areaBase(a)]);
  const ORDEN = { alta: 0, media: 1, idea: 2, bien: 3 };
  const esHecha = (local, r) => !!(hechas()[local] || {})[r.id];
  const visible = r => (!filtro || r.nivel === filtro) && (!AREA || areaBase(r.area) === AREA) && (!Q || (r.titulo + ' ' + r.dato + ' ' + r.area + ' ' + (r.porque || '')).toLowerCase().includes(Q));
  let AREA = '', Q = '', i0 = 0, TOP3 = new Set();   // lo que ya sale en «Empieza por aquí»
  function tarjeta(local, r, conLocal) {
    const hecha = esHecha(local, r);
    return `<article class="rc2 rc-${r.nivel}${hecha ? ' rc-hecha' : ''}" style="--i:${i0++}" data-rc="${esc(r.id)}" data-local="${esc(local)}">
      <div class="rc2-ico" aria-hidden="true">${icono(r.area)}</div>
      <div class="rc2-cuerpo"><header><span class="rc-niv ${NIV[r.nivel][1]}">${NIV[r.nivel][0]}</span><span class="rc-area">${esc(r.area)}</span>${conLocal ? `<span class="rc2-local">${esc(nombreLocal(local))}</span>` : ''}</header>
        <h3>${r.titulo}</h3><p class="rc-dato">${r.dato}</p>
        <details${r.nivel === 'alta' && !hecha && !conLocal ? ' open' : ''}><summary>Por qué y qué hacer</summary><p>${r.porque}</p>
          ${r.pasos ? `<ol>${r.pasos.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}</details>
        <footer>${r.ir ? `<a class="b b-mini" href="${r.ir}" data-rcir="${esc(local)}">${esc(r.irTxt || 'Abrir')} →</a>` : ''}
          ${r.nivel !== 'bien' ? `<button type="button" class="rc2-hecho" data-rchecho>${hecha ? '↺ Deshacer' : '✓ Hecho'}</button>` : ''}</footer></div></article>`;
  }
  function resumenLocal(local, A) {
    const k = A.k; const var_ = k.totalPrev ? pc(k.total - k.totalPrev, k.totalPrev) : null;
    const chip = (t, v, cls = '', ico = '') => `<div class="rc-chip ${cls}"><small>${window.OP.ico(ico)} ${t}</small><b>${v}</b></div>`;
    return `<div class="rc-resumen">${anillo(A.nota)}
      <div class="rc-chips">
        ${chip(`Ventas ${DIASN} días`, euros(k.total), '', 'euro')}
        ${chip('Frente al periodo anterior', var_ == null ? '—' : (var_ >= 0 ? '▲ +' : '▼ ') + p1(var_) + ' %', var_ == null ? '' : var_ <= -10 ? 'mal' : var_ >= 5 ? 'bien' : '', 'grafica')}
        ${chip('Food cost real', k.fc == null ? '—' : p1(k.fc) + ' %', k.fc == null ? '' : k.fc > 33 ? 'mal' : k.fc > 30 ? 'ojo' : 'bien', 'carta')}
        ${chip('Ticket medio', k.nT ? euros(Math.round(k.tm)) : '—', '', 'ticket')}
        ${chip('Tickets con bebida', k.bebida == null ? '—' : Math.round(k.bebida) + ' %', k.bebida == null ? '' : k.bebida < 60 ? 'ojo' : 'bien', 'vaso')}
        ${chip('Peso del delivery', k.dep == null ? '—' : Math.round(k.dep) + ' %', k.dep != null && k.dep > 40 ? 'ojo' : '', 'moto')}
      </div></div>`;
  }
  function bloque(local, A, conNombre) {
    const vis = A.recs.filter(visible);
    const pend = vis.filter(r => !esHecha(local, r) && (r.nivel !== 'bien' || filtro === 'bien')).sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]);
    const bien = filtro === 'bien' ? [] : vis.filter(r => r.nivel === 'bien'), hech = vis.filter(r => r.nivel !== 'bien' && esHecha(local, r));
    const sub = (t, L) => L.length ? `<details class="rc-sub"><summary>${t} <em>${L.length}</em></summary><div class="rc-lista">${L.map(r => tarjeta(local, r)).join('')}</div></details>` : '';
    const arriba = !conNombre && TOP3.size ? pend.filter(r => !TOP3.has(r.id)) : pend;
    const cuerpo = `${resumenLocal(local, A)}<div class="rc-lista">${arriba.map(r => tarjeta(local, r)).join('') || '<p class="nota rc-vacio">Nada pendiente con este filtro.</p>'}</div>${sub('Lo que va bien', bien)}${sub('✓ Hechas', hech)}`;
    if (!conNombre) return cuerpo;
    const n = t => A.recs.filter(r => r.nivel === t && !esHecha(local, r)).length;
    return `<details class="rc-local" data-rclocal="${esc(local)}"><summary>${anillo(A.nota).replace('rc-anillo', 'rc-anillo rc-anillo-mini')}<div><b>${esc(nombreLocal(local))}</b>
      <small>${pend.length ? esc(pend[0].titulo.replace(/<[^>]+>/g, '')) : 'Todo en orden'}</small></div>
      <span class="rc-cuentas">${n('alta') ? `<span class="rc-niv rojo">${n('alta')} urgente${n('alta') > 1 ? 's' : ''}</span>` : ''}${n('media') ? `<span class="rc-niv ambar">${n('media')} a mejorar</span>` : ''}${n('idea') ? `<span class="rc-niv azul">${n('idea')} ideas</span>` : ''}</span></summary>${cuerpo}</details>`;
  }
  function cabecera(ids) {
    const todas = ids.flatMap(id => (cache[id] || { recs: [] }).recs.map(r => ({ ...r, local: id })));
    const acc = todas.filter(r => r.nivel !== 'bien'), hech = acc.filter(r => esHecha(r.local, r)).length;
    const notas = ids.map(id => cache[id] && cache[id].nota).filter(n => n != null); const media = notas.length ? Math.round(notas.reduce((s, n) => s + n, 0) / notas.length) : null;
    const pend = t => todas.filter(r => r.nivel === t && (t === 'bien' || !esHecha(r.local, r))).length;
    const tile = (t, ico, txt, sub) => `<button type="button" class="rc-tile rc-tile-${t || 'todas'} ${filtro === t ? 'activa' : ''}" data-rcfiltro="${t}"><span>${window.OP.ico(ico)}</span><b>${t ? pend(t) : acc.length - hech}</b><small>${txt}</small><i>${sub}</i></button>`;
    const pctH = acc.length ? Math.round(hech * 100 / acc.length) : 0;
    $('#rc-top').innerHTML = `<div class="rc-hero">${anillo(media)}<div class="rc-hero-txt"><small>${LOCAL === '*' ? 'Nota media de los locales' : 'Nota del local'}</small>
        <b>${media == null ? 'Sin datos suficientes' : media >= 80 ? 'Va muy bien' : media >= 60 ? 'Bien, con cosas que mejorar' : 'Hay que ponerse con ello'}</b>
        <div class="rc-prog"><i style="width:${pctH}%"></i></div><span>${hech} de ${acc.length} recomendaciones hechas · ${pctH} %</span></div>
      <div class="rc-tiles">${tile('', 'carta', 'Por hacer', 'todas')}${tile('alta', 'fuego', 'Urgentes', 'primero')}${tile('media', 'herramienta', 'A mejorar', 'esta semana')}${tile('idea', 'idea', 'Ideas', 'cuando haya tiempo')}${tile('bien', 'bien', 'Va bien', 'mantener')}</div></div>`;
    const areas = {}; todas.forEach(r => { const a = areaBase(r.area); areas[a] = (areas[a] || 0) + (r.nivel !== 'bien' && !esHecha(r.local, r) ? 1 : 0); });
    $('#rc-areas').innerHTML = `<button type="button" class="rc-area-chip ${!AREA ? 'activa' : ''}" data-rcarea="">Todas las áreas</button>` +
      Object.entries(areas).sort((a, b) => b[1] - a[1]).map(([a, n]) => `<button type="button" class="rc-area-chip ${AREA === a ? 'activa' : ''}" data-rcarea="${esc(a)}">${icono(a)} ${esc(a)}${n ? ` <em>${n}</em>` : ''}</button>`).join('');
    const top = todas.filter(r => r.nivel !== 'bien' && !esHecha(r.local, r) && visible(r)).sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]).slice(0, 3);
    const hayTop = top.length && acc.length - hech > 3 && !filtro && !Q; TOP3 = new Set(hayTop && LOCAL !== '*' ? top.map(r => r.id) : []);
    $('#rc-prioridad').innerHTML = hayTop ? `<h2 class="rc-h">Empieza por aquí</h2><div class="rc-lista rc-top3">${top.map(r => tarjeta(r.local, r, LOCAL === '*')).join('')}</div>` : '';
  }
  function pinta() {
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL]; i0 = 0;
    document.querySelectorAll('[data-rcdias]').forEach(b => b.classList.toggle('b-ok', +b.dataset.rcdias === DIASN));
    const abiertos = new Set([...document.querySelectorAll('.rc-local[open]')].map(x => x.dataset.rclocal));
    cabecera(ids);
    $('#rc-cuerpo').innerHTML = (LOCAL === '*' ? '<h2 class="rc-h">Por local</h2>' : '') + ids.map(id => cache[id] ? bloque(id, cache[id], LOCAL === '*') : '').join('');
    abiertos.forEach(id => { const el = document.querySelector(`.rc-local[data-rclocal="${id}"]`); if (el) el.open = true; });
  }
  // Lo que ha dejado hoy (o el último día) el agente que cruza todos los datos.
  async function agente() {
    const caja = $('#rc-agente'); if (!caja || !api.informesDiarios) return;
    let inf = [];
    try { inf = await api.informesDiarios(iso(new Date(Date.now() - 6 * 86400000)), iso(new Date())); } catch (e) { caja.innerHTML = ''; return; }
    const r = inf[0]; if (!r || !r.datos) { caja.innerHTML = '<div class="rc-ag vacio"><b>Agente diario</b><p class="nota">Cada mañana el agente cruza ventas, costes, Uber, Glovo, reseñas y el calendario (festivos, partidos, tiempo) y deja aquí lo más importante del día.</p></div>'; return; }
    const d = r.datos, hoy = r.fecha === iso(new Date());
    const ETQ = { alta: 'rojo', media: 'oro', idea: 'azul', bien: 'verde' };
    const filtrar = x => LOCAL === '*' || !x.local || x.local === LOCAL || x.local === 'general';
    caja.innerHTML = `<section class="rc-ag"><header><b>Agente diario</b><span class="tag ${hoy ? 'verde' : 'gris'}">${hoy ? 'hoy' : new Date(r.fecha + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })}</span></header>
      ${d.resumen ? `<p class="rc-ag-res">${esc(d.resumen)}</p>` : ''}
      ${(d.destacados || []).length ? `<ul class="rc-ag-dest">${d.destacados.filter(filtrar).map(x => `<li>${x.etiqueta ? `<span class="tag ${ETQ[x.nivel] || ''}">${esc(x.etiqueta)}</span>` : ''}${esc(x.texto || x)}</li>`).join('')}</ul>` : ''}
      ${(d.recomendaciones || []).filter(filtrar).length ? `<div class="rc-ag-recs">${d.recomendaciones.filter(filtrar).map(x => `<article class="rc-ag-rec ${ETQ[x.nivel] || ''}"><header><span class="tag ${ETQ[x.nivel] || ''}">${esc(x.etiqueta || x.nivel || 'Idea')}</span>${x.local && x.local !== 'general' ? `<small>${esc(nombreLocal(x.local))}</small>` : ''}</header><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p>${x.fuente ? `<small class="rc-ag-fuente">${esc(x.fuente)}</small>` : ''}</article>`).join('')}</div>` : ''}
      ${(d.efemerides || []).length ? `<p class="rc-ag-cal"><b>Próximos días:</b> ${d.efemerides.map(x => `<span class="tag azul">${esc(x.fecha ? new Date(x.fecha + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' · ' : '')}${esc(x.texto || x)}</span>`).join(' ')}</p>` : ''}
    </section>`;
  }
  // Lo primero al entrar: lo curioso y lo importante, en grande. Y abajo, las decisiones con un estudio detrás.
  let verTodas = false, AREAV = '';
  function vistazo(ids) {
    const C = window.OP.claves; if (!C) return; C.locales(LOCALES);
    const pintaV = D => { const H = C.hallazgos(D); if (!H.length) return ''; const areas = [...new Set(H.map(x => x.area))], L = AREAV ? H.filter(x => x.area === AREAV) : H, [p, ...r] = L, ver = verTodas || AREAV ? r : r.slice(0, 6);
      return `<div class="cv-cab"><div><h2>De un vistazo</h2><p class="nota">${C.pie(D)} · análisis automático de vuestros datos</p></div></div>
        ${areas.length > 2 ? `<div class="cv-areas" role="group" aria-label="Tema">${['', ...areas].map(a => `<button type="button" class="rc-area-chip ${AREAV === a ? 'activa' : ''}" data-cvarea="${esc(a)}">${esc(a || 'Todo')}</button>`).join('')}</div>` : ''}
        <div class="cv-mosaico">${C.tarjeta(p, 'cv-grande')}${ver.map(x => C.tarjeta(x)).join('')}</div>
        ${!AREAV && r.length > 6 ? `<button type="button" class="b cv-mas" data-cvtodas>${verTodas ? 'Ver menos' : `Ver ${r.length - 6} más`}</button>` : ''}`; };
    const el = $('#rc-vistazo'); el.innerHTML = ''; C.pinta(el, ids, DIASN, pintaV);
    el.onclick = async e => { const a = e.target.closest('[data-cvarea]'), t = e.target.closest('[data-cvtodas]'); if (!a && !t) return; if (a) AREAV = a.dataset.cvarea; else verTodas = !verTodas; el.innerHTML = pintaV(await C.datos(ids, DIASN)); };
    C.pinta($('#rc-estudios'), ids, DIASN, D => C.consejos(C.decisiones(D)));
  }
  async function cargar() {
    $('#rcm-error').hidden = true; $('#rc-cuerpo').innerHTML = '<div class="rc-esqueleto"><i></i><i></i><i></i></div>';
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL]; cache = {};
    MENSUAL = null; try { await comunes(); } catch (e) { MENSUAL = []; }
    agente(); vistazo(ids);
    try { await Promise.all(ids.map(async id => { cache[id] = analiza(await datosDe(id)); })); }
    catch (ex) { console.error(ex); $('#rcm-error').textContent = mensajeError(ex); $('#rcm-error').hidden = false; }
    pinta();
  }

  /* ── Eventos ── */
  document.querySelectorAll('[data-rcdias]').forEach(b => b.onclick = () => { DIASN = +b.dataset.rcdias; cargar(); });
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-rcfiltro]'); if (f) { filtro = f.dataset.rcfiltro; pinta(); return; }
    const ar = e.target.closest('[data-rcarea]'); if (ar) { AREA = ar.dataset.rcarea; pinta(); return; }
    const h = e.target.closest('[data-rchecho]'); if (!h) return; const a = h.closest('[data-rc]'); const si = !a.classList.contains('rc-hecha');
    marcaHecha(a.dataset.local, a.dataset.rc, si); a.classList.add(si ? 'rc-sale' : 'rc-vuelve'); setTimeout(pinta, 320); });
  { let t; $('#rc-q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { Q = e.target.value.trim().toLowerCase(); pinta(); }, 200); }); }
  // Desde «todo el negocio», el botón de una recomendación lleva a esa sección del local concreto.
  document.addEventListener('click', e => { const a = e.target.closest('a[data-rcir]'); if (!a || LOCAL !== '*') return;
    e.preventDefault(); try { localStorage.setItem('op-admin-local', a.dataset.rcir); } catch (ex) {}
    const u = new URL(location.href); u.searchParams.set('local', a.dataset.rcir); u.hash = a.getAttribute('href'); location.href = u.toString(); });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.recomendaciones = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
