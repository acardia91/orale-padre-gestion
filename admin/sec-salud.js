/* ÓRALE PADRE · admin · Salud del negocio (Panel)
   Una nota de 0 a 100 con las variables que más pesan en un restaurante, últimos 28 días frente a los 28 anteriores:
   ventas, ticket medio, food cost, cobertura de escandallos, coste del delivery (comisión + promos + anuncios),
   peso del delivery, incidencias, valoraciones y costes fijos sobre ventas. Cada variable puntúa por tramos
   (referencias habituales del sector) y la nota es la media ponderada de las que tienen datos. */
(function () {
  'use strict';
  const { api } = window.OP;
  const $ = s => document.querySelector(s);
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f = d => d.toLocaleDateString('sv-SE');
  // Puntuación lineal entre dos puntos: en «bueno» vale 100 y en «malo» 0 (vale para variables que suben o bajan)
  const tramo = (v, bueno, malo) => Math.max(0, Math.min(100, Math.round(100 * (v - malo) / (bueno - malo))));
  const estado = s => s >= 75 ? 'bien' : s >= 50 ? 'ojo' : 'mal';
  const ICON = { bien: '✓', ojo: '!', mal: '✕' };

  async function cargar(LOCAL, LOCALES) {
    const el = $('#pn-salud'); if (!el) return;
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    const fin = new Date(); fin.setDate(fin.getDate() - 1);
    const ini = new Date(fin); ini.setDate(ini.getDate() - 27);
    const finA = new Date(ini); finA.setDate(finA.getDate() - 1); const iniA = new Date(finA); iniA.setDate(iniA.getDate() - 27);
    el.classList.add('cargando');
    try {
      const [S, A, rows, docs, aj] = await Promise.all([
        window.OP.serieDiaria(ids, f(ini), f(fin)), window.OP.serieDiaria(ids, f(iniA), f(finA)),
        api.deliveryEntre(f(ini), f(fin)).catch(() => []),
        Promise.all(ids.map(id => api.docs(id, 'costes').then(d => d[0]).catch(() => null))), api.ajustesDelivery().catch(() => null)]);
      const pctG = aj && aj.glovo && aj.glovo.comision_pct != null ? +aj.glovo.comision_pct : 30, pctU = aj && aj.uber && aj.uber.comision_pct != null ? +aj.uber.comision_pct : 30, car = aj && aj.glovo && aj.glovo.sin_comision;
      // Glovo: la comisión volcada + la estimada de los días que no la traen (salvo el periodo sin comisión)
      const comGlovo = Object.entries(S).reduce((s, [d, o]) => s + (o.glovo.comision || 0) + (car && d >= car.desde && d <= car.hasta ? 0 : Math.max(0, o.glovo.eur - (o.glovo.conCom || 0)) * pctG / 100), 0);
      const suma = X => Object.values(X).reduce((t, o) => { ['local', 'uber', 'glovo'].forEach(c => { t[c].eur += o[c].eur || 0; t[c].n += o[c].n || 0;
          ['coste', 'conCoste', 'tpv', 'promos', 'anuncios', 'conNeto', 'neto', 'comision'].forEach(k => { if (o[c][k] != null) t[c][k] = (t[c][k] || 0) + o[c][k]; }); }); return t; },
        { local: { eur: 0, n: 0 }, uber: { eur: 0, n: 0 }, glovo: { eur: 0, n: 0 } });
      const T = suma(S), P = suma(A);
      const tot = x => x.local.eur + x.uber.eur + x.glovo.eur, ped = x => x.local.n + x.uber.n + x.glovo.n;
      const V = [];   // [clave, nombre, valor mostrado, puntuación|null, peso, explicación, referencia, enlace]
      // 1. Ventas frente a los 28 días anteriores
      if (tot(P)) { const d = (tot(T) - tot(P)) * 100 / tot(P); V.push(['ventas', 'Ventas', `${d >= 0 ? '+' : '−'}${p1(Math.abs(d))} %`, tramo(d, 8, -15), 2, 'Últimos 28 días frente a los 28 anteriores', 'Crecer o mantenerse', '#panel']); }
      // 2. Ticket medio
      if (ped(T) && ped(P)) { const a = tot(T) / ped(T), b = tot(P) / ped(P); const d = (a - b) * 100 / b; V.push(['ticket', 'Ticket medio', `${(a / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} € (${d >= 0 ? '+' : '−'}${p1(Math.abs(d))} %)`, tramo(d, 4, -8), 1, 'Lo que gasta cada pedido, todos los canales', 'Subir con combos, bebida y extras', '#marketing']); }
      // 3. Food cost real (productos con escandallo, sin IVA)
      if (T.local.conCoste) { const fc = T.local.coste * 100 / (T.local.conCoste / 1.1); V.push(['fc', 'Food cost', `${p1(fc)} %`, tramo(fc, 28, 40), 2.5, 'Coste de materia prima sobre venta sin IVA (sala, productos con escandallo)', '28–32 %', '#escandallos']); }
      // 4. Cobertura de escandallos
      if (T.local.tpv) { const c = Math.min(100, (T.local.conCoste || 0) * 100 / T.local.tpv); V.push(['cob', 'Ventas con escandallo', `${Math.round(c)} %`, tramo(c, 90, 40), 1, 'Parte de lo vendido en el TPV y la web cuyo coste se conoce (Last App no trae el detalle)', 'Más del 90 %', '#escandallos']); }
      // 5. Coste total del delivery: comisión + promos + anuncios sobre lo vendido
      const del = T.uber.eur + T.glovo.eur;
      if (del) { const com = (T.uber.conNeto ? (T.uber.conNeto - T.uber.neto) * T.uber.eur / T.uber.conNeto : T.uber.eur * pctU / 100) + comGlovo;
        const otros = (T.glovo.promos || 0) + (T.glovo.anuncios || 0) + (T.uber.anuncios || 0);
        const pc = (com + otros) * 100 / del; V.push(['coste_del', 'Coste del delivery', `${p1(pc)} %`, tramo(pc, 30, 45), 2, 'Comisión + promos + anuncios sobre lo vendido en Uber y Glovo', 'Menos del 33 %', '#delivery']);
        const pr = ((T.uber.promos || 0) + (T.glovo.promos || 0) + (T.uber.anuncios || 0) + (T.glovo.anuncios || 0)) * 100 / del;
        V.push(['promos', 'Promos y anuncios', `${p1(pr)} %`, tramo(pr, 3, 12), 1, 'Lo invertido en descuentos y anuncios sobre ventas de delivery', 'Menos del 5 %', '#marketing']); }
      // 6. Peso del delivery
      if (tot(T)) { const w = del * 100 / tot(T); V.push(['mix', 'Peso del delivery', `${Math.round(w)} %`, w <= 55 ? 100 : tramo(w, 55, 80), 1, 'Parte de las ventas que paga comisión', 'Menos del 55 %', '#delivery']); }
      // 7. Incidencias (errores + cancelados) y 8. valoraciones, de delivery_diario
      const R = (rows || []).filter(r => ids.includes(r.local));
      const pd = R.reduce((s, r) => s + (+r.pedidos || 0), 0), inc = R.reduce((s, r) => s + (+r.errores || 0) + (+r.cancelados || 0), 0);
      if (pd) { const x = inc * 100 / pd; V.push(['inc', 'Incidencias delivery', `${p1(x)} %`, tramo(x, 1.5, 7), 1.5, 'Pedidos con error o cancelados', 'Menos del 3 %', '#delivery']); }
      const vs = R.filter(r => r.valoracion != null).map(r => +r.valoracion > 5 ? +r.valoracion : +r.valoracion * 20);
      if (vs.length) { const m = vs.reduce((a, b) => a + b, 0) / vs.length; V.push(['val', 'Valoraciones', `${Math.round(m)} / 100`, tramo(m, 93, 80), 1.5, 'Media de las valoraciones de Uber y Glovo (4,6 ★ ≈ 92)', '4,6 ★ o 92 % o más', '#resenas']); }
      // 9. Costes fijos sobre ventas (si están apuntados en Rentabilidad → Costes)
      const fijos = docs.reduce((s, d) => s + (d && d.datos && d.datos.fijos ? Object.values(d.datos.fijos).reduce((a, b) => a + (+b || 0), 0) : 0), 0);
      const conFijos = docs.filter(d => d && d.datos && d.datos.fijos && Object.keys(d.datos.fijos).length).length;
      if (fijos && conFijos === ids.length && tot(T)) { const vm = tot(T) / 100 / 1.1 * 30 / 28; const x = fijos * 100 / vm; V.push(['fijos', 'Costes fijos', `${Math.round(x)} %`, tramo(x, 30, 50), 2, 'Personal, alquiler y resto de fijos sobre venta mensual sin IVA', 'Menos del 35 %', '#rentabilidad']); }
      else V.push(['fijos', 'Costes fijos', 'sin datos', null, 0, conFijos ? 'Faltan los costes fijos de algún local' : 'Apunta los costes fijos de cada local para medirlos', 'Menos del 35 %', '#rentabilidad']);

      const conDato = V.filter(v => v[3] != null), peso = conDato.reduce((s, v) => s + v[4], 0);
      const nota = peso ? Math.round(conDato.reduce((s, v) => s + v[3] * v[4], 0) / peso) : null;
      const peor = conDato.slice().sort((a, b) => a[3] - b[3]).slice(0, 2).filter(v => v[3] < 60);
      const e = nota == null ? 'vacio' : estado(nota);
      el.innerHTML = `<div class="panel-cab"><div><h2>Salud del negocio</h2><span class="nota">Últimos 28 días · ${ids.length > 1 ? 'todos los locales' : 'este local'} · ${conDato.length} de ${V.length} variables con datos</span></div><a class="b b-mini" href="#recomendaciones">Ver recomendaciones</a></div>
        <div class="sl-cuerpo">
          <div class="sl-nota"><div class="rc-anillo sl-anillo ${e}" style="--v:${nota || 0}"><b>${nota ?? '—'}</b><small>de 100</small></div>
            <p class="sl-frase ${e}">${nota == null ? 'Faltan datos' : nota >= 75 ? 'Buena salud' : nota >= 50 ? 'Aguanta, con puntos a vigilar' : 'Necesita atención'}</p>
            ${peor.length ? `<p class="nota">Lo que más baja la nota: <b>${peor.map(v => v[1].toLowerCase()).join('</b> y <b>')}</b>.</p>` : nota != null ? '<p class="nota">Ninguna variable está en zona roja.</p>' : ''}</div>
          <ul class="sl-vars">${V.map(([k, n, val, s, w, exp, ref, h]) => `<li class="${s == null ? 'vacio' : estado(s)}" title="${exp}">
            <span class="sl-ico" aria-hidden="true">${s == null ? '·' : ICON[estado(s)]}</span>
            <a href="${h}"><b>${n}</b><small>${exp} · objetivo: ${ref}</small></a>
            <em>${val}</em><i class="sl-barra"><u style="width:${s ?? 0}%"></u></i></li>`).join('')}</ul></div>`;
    } catch (ex) { console.error(ex); el.innerHTML = '<div class="panel-cab"><h2>Salud del negocio</h2></div><p class="nota">No se ha podido calcular ahora.</p>'; }
    el.classList.remove('cargando');
  }
  window.OP.salud = { cargar };
})();
