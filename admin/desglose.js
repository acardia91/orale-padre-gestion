/* ÓRALE PADRE · admin · Desglose por segmentos
   Un mismo panel para varias áreas: se elige por qué cortar (turno, día, canal, cobro…) y, si el área lo permite,
   al pulsar una fila la pantalla enseña sólo eso. Se pueden combinar varios cortes. No pide datos: usa los que ya tiene cada área. */
(function () {
  'use strict';
  const OP = window.OP = window.OP || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const F = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' });
  const memo = new Map(), DS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function cuando(f) {
    let x = memo.get(f); if (x) return x;
    const p = {}; F.formatToParts(new Date(f)).forEach(o => { p[o.type] = o.value; });
    x = { h: +p.hour, s: DS.indexOf(p.weekday), dia: `${p.year}-${p.month}-${p.day}` };
    if (memo.size > 60000) memo.clear(); memo.set(f, x); return x;
  }
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const TURNOS = ['Comida (hasta las 17 h)', 'Tarde (de 17 a 20 h)', 'Cena (desde las 20 h)'];
  const tramos = (cortes, uni) => { const n = cortes.map((c, i) => i === cortes.length - 1 ? `${c} ${uni} o más` : i === 0 ? `Menos de ${cortes[1]} ${uni}` : `De ${c} a ${cortes[i + 1]} ${uni}`);
    return { orden: n, de: v => { let i = 0; while (i < cortes.length - 1 && v >= cortes[i + 1]) i++; return n[i]; } }; };
  // Cortes que se repiten en varias áreas. «cual» saca la fecha o el importe (céntimos) de cada elemento.
  const corte = {
    turno: cual => ({ id: 'turno', n: 'Turno', orden: TURNOS, de: x => { const h = cuando(cual(x)).h; return TURNOS[h >= 20 || h < 6 ? 2 : h >= 17 ? 1 : 0]; } }),
    dia: cual => ({ id: 'dia', n: 'Día', orden: DIAS, de: x => DIAS[cuando(cual(x)).s] }),
    importe: (cual, cortes = [0, 15, 25, 40, 60]) => { const t = tramos(cortes, '€'); return { id: 'importe', n: 'Importe', orden: t.orden, de: x => t.de(cual(x) / 100) }; },
  };
  const diasDistintos = (xs, cual) => new Set(xs.map(x => cuando(cual(x)).dia)).size || 1;

  /* o = { el, id, titulo, nota, dims, valor(xs), texto(valor), sub(xs, dim), frase(filas, dim), alFiltrar } */
  function crea(o) {
    const el = document.querySelector(o.el); let datos = [], dim = o.dims[0].id, sel = {}, antes = '';
    const D = id => o.dims.find(d => d.id === id);
    const claves = (d, x) => { const k = d.de(x); return Array.isArray(k) ? k : [k]; };
    const pasa = (x, menos) => Object.keys(sel).every(id => id === menos || claves(D(id), x).includes(sel[id]));
    const filtra = xs => Object.keys(sel).length ? xs.filter(x => pasa(x)) : xs;
    const etiqueta = () => Object.values(sel).map(v => String(v).replace(/ \(.*\)$/, '')).join(' · ');
    function grupos(d, xs) {
      const m = new Map(); xs.forEach(x => claves(d, x).forEach(k => { if (k == null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }));
      const f = [...m].map(([k, ys]) => ({ k, xs: ys, v: o.valor(ys) }));
      return d.orden ? f.sort((a, b) => d.orden.indexOf(a.k) - d.orden.indexOf(b.k)) : f.sort((a, b) => b.v - a.v);
    }
    function pinta() {
      const hay = o.dims.filter(d => !(d.si && !d.si()) && (sel[d.id] != null || new Set(datos.flatMap(x => claves(d, x))).size > 1));
      el.hidden = !datos.length || !hay.length; const eti = etiqueta();
      document.querySelectorAll(`[data-dsg="${o.id}"]`).forEach(x => { x.textContent = eti ? 'Viendo: ' + eti : ''; x.hidden = !eti; });
      if (el.hidden) { el.innerHTML = antes = ''; return; }
      if (!hay.some(d => d.id === dim)) dim = hay[0].id;
      const d = D(dim), base = datos.filter(x => pasa(x, dim)), filas = grupos(d, base), total = o.valor(base), max = Math.max(1, ...filas.map(f => f.v)), pulsa = !!o.alFiltrar;
      const tope = 12, ver = filas.slice(0, tope), frase = o.frase && filas.length > 1 ? o.frase(filas, d, total) : '';
      const html = `<div class="panel-cab"><h2>${esc(o.titulo)}</h2></div>${o.nota ? `<p class="nota">${esc(o.nota)}</p>` : ''}
        <div class="ev-seg dsg-ver" role="group" aria-label="Desglosar por">${hay.map(x => `<button type="button" data-dsgd="${x.id}" class="${x.id === dim ? 'activa' : ''}" aria-pressed="${x.id === dim}">${esc(x.n)}</button>`).join('')}</div>
        ${eti ? `<div class="dsg-sel"><span>Viendo:</span>${Object.keys(sel).map(id => `<button type="button" data-dsgq="${id}" aria-label="Quitar ${esc(sel[id])}">${esc(String(sel[id]).replace(/ \(.*\)$/, ''))}<i aria-hidden="true">×</i></button>`).join('')}<b>${o.texto(o.valor(filtra(datos)))}</b></div>` : ''}
        <div class="dsg-filas">${ver.map((f, i) => { const on = sel[dim] === f.k, dentro = `<span class="dsg-n">${esc(f.k)}</span><b>${o.texto(f.v)}</b><em>${total ? Math.round(f.v * 100 / total) : 0} %</em><span class="dsg-b" aria-hidden="true"><i style="width:${Math.max(f.v ? 1 : 0, f.v * 100 / max)}%"></i></span><small>${esc(o.sub(f.xs, d))}</small>`;
          return pulsa ? `<button type="button" data-dsgf="${i}" class="${on ? 'on' : sel[dim] != null ? 'no' : ''}" aria-pressed="${on}">${dentro}</button>` : `<div>${dentro}</div>`; }).join('')}</div>
        ${filas.length > tope ? `<p class="nota">Se ven los ${tope} mayores de ${filas.length}.</p>` : ''}${frase ? `<p class="dsg-frase">${esc(frase)}</p>` : ''}`;
      if (html === antes) return; antes = html;
      const foco = el.contains(document.activeElement) ? ['dsgd', 'dsgf', 'dsgq'].map(k => document.activeElement.dataset[k] != null ? `[data-${k}="${document.activeElement.dataset[k]}"]` : '').join('') : '', x = (el.querySelector('.dsg-ver') || {}).scrollLeft || 0;
      el.innerHTML = html; el._filas = ver; el.querySelector('.dsg-ver').scrollLeft = x;
      if (foco && el.querySelector(foco)) el.querySelector(foco).focus({ preventScroll: true });
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.dsgd) { dim = b.dataset.dsgd; pinta(); return; }
      if (b.dataset.dsgq) delete sel[b.dataset.dsgq];
      else if (b.dataset.dsgf) { const k = el._filas[+b.dataset.dsgf].k; if (sel[dim] === k) delete sel[dim]; else sel[dim] = k; } else return;
      pinta(); o.alFiltrar();
    });
    return {
      // Al llegar datos nuevos (otro periodo) se conserva el filtro si aún tiene sentido; si no, se quita solo.
      pon(xs) { datos = xs; Object.keys(sel).forEach(id => { if (!xs.some(x => claves(D(id), x).includes(sel[id]))) delete sel[id]; }); pinta(); },
      filtra, etiqueta, hay: () => Object.keys(sel).length > 0,
    };
  }
  OP.desglose = { crea, corte, cuando, diasDistintos, tramos };
})();
