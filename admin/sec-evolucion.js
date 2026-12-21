/* ÓRALE PADRE · admin · Panel → Evolución
   Gráfica de líneas por día del periodo actual frente a un periodo de comparación del mismo
   número de días (alineado por día de la semana cuando el periodo va por semanas), en facturación,
   pedidos o ticket medio; total, por canal (local, Uber, Glovo) o los tres a la vez.
   Termina en «ayer» por defecto: Uber, Glovo y Last App se vuelcan al día siguiente. */
(function () {
  'use strict';
  const { euros } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f = d => d.toLocaleDateString('sv-SE');
  const dia = s => new Date(s + 'T12:00');
  const suma = (s, n) => { const d = dia(s); d.setDate(d.getDate() + n); return f(d); };
  const entre = (a, b) => Math.round((dia(b) - dia(a)) / 86400000) + 1;
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const eur0 = c => Math.round(c / 100).toLocaleString('es-ES') + ' €';
  const CANAL = { total: ['Total', 'var(--burdeos)'], local: ['Local', 'var(--local)'], uber: ['Uber Eats', 'var(--uber)'], glovo: ['Glovo', 'var(--glovo)'] };
  const DS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

  let LOCAL, LOCALES = [], periodo = '7', comp = 'prev', metrica = 'eur', canal = 'total', pers = null, ULT = null;

  function rangos() {
    const ayer = suma(f(new Date()), -1);
    let a, b = ayer;
    if (periodo === '7') a = suma(b, -6);
    else if (periodo === '28') a = suma(b, -27);
    else if (periodo === '84') a = suma(b, -83);
    else if (periodo === 'mes') { const d = dia(ayer); a = f(new Date(d.getFullYear(), d.getMonth(), 1)); }
    else { a = pers ? pers[0] : suma(b, -13); b = pers ? pers[1] : b; if (a > b) [a, b] = [b, a]; }
    const n = entre(a, b);
    let ca, cb;
    if (comp === '4s') { ca = suma(a, -28); cb = suma(b, -28); }
    else if (comp === 'ano') { ca = suma(a, -364); cb = suma(b, -364); }
    else if (periodo === 'mes') {   // mismo tramo del mes anterior (del 1 al mismo día), recortado si ese mes es más corto
      const d = dia(a); const pm = new Date(d.getFullYear(), d.getMonth() - 1, 1); const finPm = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
      ca = f(pm); cb = f(new Date(pm.getFullYear(), pm.getMonth(), Math.min(finPm, dia(b).getDate())));
    } else { cb = suma(a, -1); ca = suma(cb, -(n - 1)); }
    return { a, b, ca, cb, n, cn: entre(ca, cb) };
  }
  const nombreComp = () => comp === '4s' ? 'hace 4 semanas' : comp === 'ano' ? 'hace un año' : periodo === 'mes' ? 'mismos días del mes anterior' : 'periodo anterior';

  const valor = (o, c, m) => {
    if (!o) return 0;
    const pick = k => o[k] || { eur: 0, n: 0 };
    const x = c === 'total' ? ['local', 'uber', 'glovo'].reduce((s, k) => ({ eur: s.eur + pick(k).eur, n: s.n + pick(k).n }), { eur: 0, n: 0 }) : pick(c);
    return m === 'eur' ? x.eur : m === 'n' ? x.n : (x.n ? x.eur / x.n : null);
  };
  const totalDe = (serie, dias, c, m) => {
    if (m === 'tm') { const e = dias.reduce((s, d) => s + valor(serie[d], c, 'eur'), 0), n = dias.reduce((s, d) => s + valor(serie[d], c, 'n'), 0); return n ? e / n : 0; }
    return dias.reduce((s, d) => s + (valor(serie[d], c, m) || 0), 0);
  };
  const fmt = (v, m) => m === 'n' ? Math.round(v).toLocaleString('es-ES') : m === 'tm' ? euros(Math.round(v)) : eur0(v);
  const fmtEje = (v, m) => m === 'n' ? Math.round(v).toLocaleString('es-ES') : v >= 100000 ? p1(v / 100000) + ' k€' : Math.round(v / 100) + ' €';
  const delta = (a, b) => b ? (a - b) * 100 / b : (a ? null : 0);
  const chip = d => d == null ? '<em class="ev-d nuevo">nuevo</em>' : `<em class="ev-d ${d > 0.5 ? 'sube' : d < -0.5 ? 'baja' : 'igual'}">${d > 0.5 ? '▲' : d < -0.5 ? '▼' : '='} ${p1(Math.abs(d))} %</em>`;
  const escala = max => { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };

  async function cargar() {
    const box = $('#ev-graf'); if (!box) return;
    document.querySelectorAll('[data-evp]').forEach(b => b.classList.toggle('activa', b.dataset.evp === periodo));
    document.querySelectorAll('[data-evm]').forEach(b => b.classList.toggle('activa', b.dataset.evm === metrica));
    document.querySelectorAll('[data-evc]').forEach(b => b.classList.toggle('activa', b.dataset.evc === canal));
    $('#ev-pers').hidden = periodo !== 'pers';
    const R = rangos();
    if (periodo === 'pers') { $('#ev-desde').value = R.a; $('#ev-hasta').value = R.b; }
    const L = s => dia(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    $('#ev-rango').textContent = `${L(R.a)} – ${L(R.b)} (${R.n} días) frente a ${L(R.ca)} – ${L(R.cb)} · ${nombreComp()}`;
    box.classList.add('cargando');
    const ids = LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL];
    let serie;
    try { serie = await window.OP.serieDiaria(ids, R.ca < R.a ? R.ca : R.a, R.b > R.cb ? R.b : R.cb); }
    catch (e) { box.innerHTML = `<p class="aviso">${esc(window.OP.mensajeError(e))}</p>`; box.classList.remove('cargando'); return; }
    box.classList.remove('cargando');
    ULT = { R, serie }; pinta();
  }

  function pinta() {
    if (!ULT) return; const { R, serie } = ULT;
    const dias = [], diasC = [];
    for (let i = 0; i < R.n; i++) dias.push(suma(R.a, i));
    for (let i = 0; i < R.cn; i++) diasC.push(suma(R.ca, i));
    const hoyF = f(new Date());

    // ── Tarjetas: total y cada canal, con su variación ──
    $('#ev-kpis').innerHTML = ['total', 'local', 'uber', 'glovo'].map(c => {
      const v = totalDe(serie, dias, c, metrica), w = totalDe(serie, diasC, c, metrica); const d = delta(v, w);
      const extra = metrica === 'eur' ? `${Math.round(totalDe(serie, dias, c, 'n'))} ${c === 'local' ? 'tickets' : c === 'total' ? 'tickets y pedidos' : 'pedidos'}` : metrica === 'n' ? eur0(totalDe(serie, dias, c, 'eur')) : '';
      return `<button type="button" class="ev-k${canal === c ? ' activa' : ''}" data-evc="${c}" style="--c:${CANAL[c][1]}">
        <small><i></i>${CANAL[c][0]}</small><b>${fmt(v, metrica)}</b>${chip(d)}
        <span>antes ${fmt(w, metrica)}${extra ? ' · ' + extra : ''}</span></button>`;
    }).join('');

    // ── Gráfica ──
    const lineas = canal === 'todos' ? ['local', 'uber', 'glovo'] : [canal];
    const cur = lineas.map(c => dias.map(d => valor(serie[d], c, metrica)));
    const ant = lineas.map(c => diasC.map(d => valor(serie[d], c, metrica)));
    const max = escala(Math.max(1, ...cur.flat().filter(x => x != null), ...ant.flat().filter(x => x != null)) * 1.05);
    const box = $('#ev-graf'); const W = Math.max(320, box.clientWidth || 700), H = 260, pl = 54, pr = 14, pt = 14, pb = 34;
    const n = Math.max(R.n, R.cn), X = i => pl + (n <= 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), Y = v => pt + (H - pt - pb) * (1 - v / max);
    const path = arr => { let s = '', on = false; arr.forEach((v, i) => { if (v == null) { on = false; return; } s += (on ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1) + ' '; on = true; }); return s; };
    const color = c => CANAL[c][1];
    const cada = Math.ceil(n / Math.max(4, Math.floor((W - pl) / 46)));
    let svg = `<svg class="ev-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Evolución diaria">`;
    [0, .25, .5, .75, 1].forEach(t => { const y = Y(max * t); svg += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="ev-rej"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end" class="ev-eje">${fmtEje(max * t, metrica)}</text>`; });
    dias.forEach((d, i) => { if (i % cada && i !== n - 1) return; const z = dia(d); svg += `<text x="${X(i)}" y="${H - 12}" text-anchor="middle" class="ev-eje${d === hoyF ? ' hoy' : ''}">${DS[z.getDay()]} ${z.getDate()}</text>`; });
    // Área bajo la línea actual (sólo con una línea, para no ensuciar)
    if (lineas.length === 1) { const a = cur[0]; const pts = a.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean);
      if (pts.length > 1) svg += `<path class="ev-area" style="fill:${color(lineas[0] === 'total' ? 'total' : lineas[0])}" d="M${pts[0][0]} ${Y(0)} ${pts.map(p => 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')} L${pts[pts.length - 1][0]} ${Y(0)} Z"/>`; }
    lineas.forEach((c, j) => { svg += `<path class="ev-ant" style="stroke:${lineas.length === 1 ? 'var(--humo)' : color(c)}" d="${path(ant[j])}"/>`; });
    lineas.forEach((c, j) => { svg += `<path class="ev-cur" style="stroke:${color(c)}" d="${path(cur[j])}"/>`;
      if (n <= 31) cur[j].forEach((v, i) => { if (v != null) svg += `<circle cx="${X(i)}" cy="${Y(v)}" r="3.2" class="ev-pt" style="stroke:${color(c)}"/>`; }); });
    svg += `<line class="ev-cruz" id="ev-cruz" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"/>`;
    for (let i = 0; i < n; i++) { const x0 = i === 0 ? pl : (X(i - 1) + X(i)) / 2, x1 = i === n - 1 ? W - pr : (X(i) + X(i + 1)) / 2; svg += `<rect class="ev-hit" data-evi="${i}" x="${x0}" y="${pt}" width="${Math.max(1, x1 - x0)}" height="${H - pt - pb}"/>`; }
    svg += '</svg>';
    box.innerHTML = svg;
    box._dat = { dias, diasC, cur, ant, lineas, X };

    $('#ev-ley').innerHTML = lineas.map(c => `<span><i style="background:${color(c)}"></i>${CANAL[c][0]} · actual</span>`).join('') +
      `<span><i class="disc" style="border-color:${lineas.length === 1 ? 'var(--humo)' : 'var(--tinta-2)'}"></i>Comparación (${esc(nombreComp())})</span>`;

    // ── Lectura rápida: mejor y peor día, y días que más empujan la diferencia ──
    const tot = dias.map(d => valor(serie[d], canal === 'todos' ? 'total' : canal, metrica) || 0);
    const totA = diasC.map(d => valor(serie[d], canal === 'todos' ? 'total' : canal, metrica) || 0);
    const iMax = tot.indexOf(Math.max(...tot)), iMin = tot.indexOf(Math.min(...tot));
    const difs = dias.map((d, i) => [d, tot[i] - (totA[i] || 0)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2);
    const nom = d => dia(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
    const sinDatos = dias.filter(d => !valor(serie[d], 'total', 'n')).length;
    // Último día con algún canal sin volcar: se avisa, porque la bajada no es real.
    const uv = ULT.serie[ULT.R.b] || {}, faltan = ['local', 'uber', 'glovo'].filter(c => !(uv[c] && uv[c].eur) && dias.filter(d => ULT.serie[d] && ULT.serie[d][c] && ULT.serie[d][c].eur).length > dias.length * .6).map(c => CANAL[c][0]);
    $('#ev-nota').innerHTML = tot.some(Boolean)
      ? `Mejor día: <b>${nom(dias[iMax])}</b> (${fmt(tot[iMax], metrica)}) · más flojo: <b>${nom(dias[iMin])}</b> (${fmt(tot[iMin], metrica)}). ` +
        (metrica !== 'tm' ? `Lo que más mueve la diferencia: ${difs.map(([d, v]) => `${nom(d)} <b class="${v >= 0 ? 'txt-bien' : 'txt-mal'}">${v >= 0 ? '+' : '−'}${fmt(Math.abs(v), metrica)}</b>`).join(' y ')}.` : '') +
        (sinDatos ? ` <span class="txt-ojo">${sinDatos} ${sinDatos === 1 ? 'día' : 'días'} sin datos en el periodo actual.</span>` : '') +
        (faltan.length ? ` <span class="txt-ojo">Ojo: el último día aún no tiene ${faltan.join(' ni ')}; la caída puede ser sólo eso.</span>` : '')
      : 'Sin ventas en este periodo.';
  }

  // ── Ayuda al pasar por la gráfica ──
  const tip = document.createElement('div'); tip.className = 'an-tip ev-tip'; tip.hidden = true; document.body.appendChild(tip);
  document.addEventListener('pointermove', e => {
    const r = e.target.closest && e.target.closest('.ev-hit'); const box = $('#ev-graf');
    if (!r || !box || !box._dat) { if (!tip.hidden && !(e.target.closest && e.target.closest('#ev-graf'))) { tip.hidden = true; const c = $('#ev-cruz'); if (c) c.setAttribute('x1', -10), c.setAttribute('x2', -10); } return; }
    const i = +r.dataset.evi; const { dias, diasC, cur, ant, lineas, X } = box._dat;
    const cz = $('#ev-cruz'); cz.setAttribute('x1', X(i)); cz.setAttribute('x2', X(i));
    const L = s => s ? dia(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) : '—';
    tip.innerHTML = `<strong>${L(dias[i])}</strong><div class="an-tip-nota">frente a ${L(diasC[i])}</div>` + lineas.map((c, j) => {
      const v = cur[j][i], w = ant[j][i]; return `<div><i class="an-punto" style="background:${CANAL[c][1]}"></i>${CANAL[c][0]}<b>${v == null ? '—' : fmt(v, metrica)}</b></div>
        <div class="an-tip-nota">antes ${w == null ? '—' : fmt(w, metrica)} ${v != null && w != null ? chip(delta(v, w)) : ''}</div>`; }).join('');
    tip.hidden = false; const w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, e.clientX + 14)) + 'px';
    tip.style.top = Math.max(8, e.clientY + window.scrollY - tip.offsetHeight - 14) + 'px';
  });

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-evp],[data-evm],[data-evc]'); if (!b || !b.closest('#pn-evol')) return;
    if (b.dataset.evp) { periodo = b.dataset.evp; cargar(); return; }
    if (b.dataset.evm) metrica = b.dataset.evm; if (b.dataset.evc) canal = b.dataset.evc;
    document.querySelectorAll('[data-evm]').forEach(x => x.classList.toggle('activa', x.dataset.evm === metrica));
    document.querySelectorAll('#pn-evol .ev-seg [data-evc]').forEach(x => x.classList.toggle('activa', x.dataset.evc === canal));
    pinta();
  });
  const cambiaPers = () => { const a = $('#ev-desde').value, b = $('#ev-hasta').value; if (a && b) { pers = [a, b]; cargar(); } };
  $('#ev-desde').onchange = cambiaPers; $('#ev-hasta').onchange = cambiaPers;
  $('#ev-comp').onchange = e => { comp = e.target.value; cargar(); };
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if ($('#ev-graf') && $('#ev-graf').offsetParent) pinta(); }, 150); });

  window.OP.evolucion = { cargar: (l, locales) => { LOCAL = l; LOCALES = locales || []; return cargar(); } };
})();
