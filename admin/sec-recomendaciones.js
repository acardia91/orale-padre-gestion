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
    const tramos = []; for (let a = new Date(d); a < h;) { const b = new Date(Math.min(h, a.getTime() + 7 * 86400000)); tramos.push([a.toISOString(), b.toISOString()]); a = b; }
    return (await Promise.all(tramos.map(([a, b]) => fn(local, a, b).catch(() => [])))).flat();
  }

  async function datosDe(local) {
    const h = new Date(); h.setHours(0, 0, 0, 0); h.setDate(h.getDate() + 1);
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
      ficha: (fichas || {})[local], gres: (gres || []).filter(r => r.local === local), reservas, proximas };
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
      const hh = +dt.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }); porHora[hh] = (porHora[hh] || 0) + v; };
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
        if (v < 20000) return; const ef = pc(v - n, v), queda = 100 - ef - (baseCon ? fc : 30);
        const d = `${euros(v - n)} de ${euros(v)} vendidos · de cada 100 € te quedan unos ${Math.round(queda)} € después de plataforma y producto${baseCon ? '' : ' (producto estimado al 30 %)'}`;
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

    // Nota del local
    const alta = R.filter(r => r.nivel === 'alta').length, media = R.filter(r => r.nivel === 'media').length;
    const nota = total ? Math.max(0, 100 - alta * 14 - media * 6) : null;
    const ORD = { alta: 0, media: 1, idea: 2, bien: 3 };
    R.sort((a, b) => ORD[a.nivel] - ORD[b.nivel]);
    return { recs: R, nota, k: { total, totalPrev, ventas, dv: dv.ventas, tm, nT, fc: baseCon ? fc : null, bebida: conLineas >= 20 && bebidas.size ? pc(conBebida, conLineas) : null, dep: total ? pc(dv.ventas, total) : null } };
  }

  /* ══ Pintar ══ */
  const NIV = { alta: ['Urgente', 'rojo'], media: ['Mejorar', 'ambar'], idea: ['Idea', 'azul'], bien: ['Va bien', 'verde'] };
  const anillo = n => n == null ? '<div class="rc-anillo vacio"><b>—</b></div>'
    : `<div class="rc-anillo ${n >= 80 ? 'bien' : n >= 60 ? 'ojo' : 'mal'}" style="--v:${n}"><b>${n}</b><small>de 100</small></div>`;
  function tarjeta(local, r) {
    const hecha = !!(hechas()[local] || {})[r.id];
    return `<article class="rc rc-${r.nivel}${hecha ? ' rc-hecha' : ''}" data-rc="${esc(r.id)}" data-local="${esc(local)}">
      <header><span class="rc-niv ${NIV[r.nivel][1]}">${NIV[r.nivel][0]}</span><span class="rc-area">${esc(r.area)}</span>
        ${r.nivel !== 'bien' ? `<label class="rc-check"><input type="checkbox" data-rchecha ${hecha ? 'checked' : ''}> Hecho</label>` : ''}</header>
      <h3>${r.titulo}</h3><p class="rc-dato">${r.dato}</p>
      <details${r.nivel === 'alta' && !hecha ? ' open' : ''}><summary>Por qué y qué hacer</summary><p>${r.porque}</p>
        ${r.pasos ? `<ol>${r.pasos.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}</details>
      ${r.ir ? `<a class="b b-mini" href="${r.ir}" data-rcir="${esc(local)}">${esc(r.irTxt || 'Abrir')} →</a>` : ''}</article>`;
  }
  function resumenLocal(local, A) {
    const k = A.k; const var_ = k.totalPrev ? pc(k.total - k.totalPrev, k.totalPrev) : null;
    const chip = (t, v, cls = '') => `<div class="rc-chip ${cls}"><small>${t}</small><b>${v}</b></div>`;
    return `<div class="rc-resumen">${anillo(A.nota)}
      <div class="rc-chips">
        ${chip(`Ventas ${DIASN} días`, euros(k.total), '')}
        ${chip('Frente al periodo anterior', var_ == null ? '—' : (var_ >= 0 ? '+' : '') + p1(var_) + ' %', var_ == null ? '' : var_ <= -10 ? 'mal' : var_ >= 5 ? 'bien' : '')}
        ${chip('Food cost real', k.fc == null ? '—' : p1(k.fc) + ' %', k.fc == null ? '' : k.fc > 33 ? 'mal' : k.fc > 30 ? 'ojo' : 'bien')}
        ${chip('Ticket medio', k.nT ? euros(Math.round(k.tm)) : '—')}
        ${chip('Tickets con bebida', k.bebida == null ? '—' : Math.round(k.bebida) + ' %', k.bebida == null ? '' : k.bebida < 60 ? 'ojo' : 'bien')}
        ${chip('Peso del delivery', k.dep == null ? '—' : Math.round(k.dep) + ' %', k.dep != null && k.dep > 40 ? 'ojo' : '')}
      </div></div>`;
  }
  function bloque(local, A, conNombre) {
    const pend = A.recs.filter(r => r.nivel !== 'bien' && !(hechas()[local] || {})[r.id]);
    const vis = A.recs.filter(r => !filtro || r.nivel === filtro);
    const cuerpo = `${resumenLocal(local, A)}<div class="rc-lista">${vis.map(r => tarjeta(local, r)).join('') || '<p class="nota">Nada en este filtro.</p>'}</div>`;
    if (!conNombre) return cuerpo;
    const n = t => A.recs.filter(r => r.nivel === t).length;
    return `<details class="rc-local" ${LOCALES.length <= 1 ? 'open' : ''} data-rclocal="${esc(local)}"><summary><b>${esc(nombreLocal(local))}</b>
      <span class="rc-mini ${A.nota == null ? '' : A.nota >= 80 ? 'bien' : A.nota >= 60 ? 'ojo' : 'mal'}">${A.nota == null ? 'sin datos' : A.nota + ' / 100'}</span>
      ${n('alta') ? `<span class="rc-niv rojo">${n('alta')} urgente${n('alta') > 1 ? 's' : ''}</span>` : ''}${n('media') ? `<span class="rc-niv ambar">${n('media')} a mejorar</span>` : ''}
      <small>${pend.length ? esc(pend[0].titulo.replace(/<[^>]+>/g, '')) : 'Todo en orden'}</small></summary>${cuerpo}</details>`;
  }
  function pinta() {
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    document.querySelectorAll('[data-rcdias]').forEach(b => b.classList.toggle('b-ok', +b.dataset.rcdias === DIASN));
    document.querySelectorAll('[data-rcfiltro]').forEach(b => b.classList.toggle('activa', b.dataset.rcfiltro === filtro));
    const abiertos = new Set([...document.querySelectorAll('.rc-local[open]')].map(x => x.dataset.rclocal));
    $('#rc-cuerpo').innerHTML = ids.map(id => cache[id] ? bloque(id, cache[id], LOCAL === '*') : '').join('');
    abiertos.forEach(id => { const el = document.querySelector(`.rc-local[data-rclocal="${id}"]`); if (el) el.open = true; });
    const todas = ids.flatMap(id => (cache[id] || { recs: [] }).recs);
    const c = t => todas.filter(r => r.nivel === t).length;
    document.querySelectorAll('[data-rcfiltro]').forEach(b => { const t = b.dataset.rcfiltro; const em = b.querySelector('em'); if (em) em.textContent = t ? c(t) : todas.length; });
  }
  async function cargar() {
    $('#rc-error').hidden = true; $('#rc-cuerpo').innerHTML = '<p class="nota rc-cargando">Analizando los datos del local…</p>';
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL]; cache = {};
    try { await Promise.all(ids.map(async id => { cache[id] = analiza(await datosDe(id)); })); }
    catch (ex) { console.error(ex); $('#rc-error').textContent = mensajeError(ex); $('#rc-error').hidden = false; }
    pinta();
  }

  /* ── Eventos ── */
  document.querySelectorAll('[data-rcdias]').forEach(b => b.onclick = () => { DIASN = +b.dataset.rcdias; cargar(); });
  document.querySelectorAll('[data-rcfiltro]').forEach(b => b.onclick = () => { filtro = b.dataset.rcfiltro; pinta(); });
  document.addEventListener('change', e => { if (!e.target.matches('[data-rchecha]')) return; const a = e.target.closest('[data-rc]'); marcaHecha(a.dataset.local, a.dataset.rc, e.target.checked); a.classList.toggle('rc-hecha', e.target.checked); });
  // Desde «todo el negocio», el botón de una recomendación lleva a esa sección del local concreto.
  document.addEventListener('click', e => { const a = e.target.closest('a[data-rcir]'); if (!a || LOCAL !== '*') return;
    e.preventDefault(); try { localStorage.setItem('op-admin-local', a.dataset.rcir); } catch (ex) {}
    const u = new URL(location.href); u.searchParams.set('local', a.dataset.rcir); u.hash = a.getAttribute('href'); location.href = u.toString(); });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.recomendaciones = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
