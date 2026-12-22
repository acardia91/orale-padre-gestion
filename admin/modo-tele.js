/* ÓRALE PADRE · admin · modo tele: las cifras a pantalla completa, para una tele o una tablet en la oficina.
   Pasa de escena cada 14 s, vuelve a pedir los datos cada 5 minutos y no deja que la pantalla se apague (si el navegador puede). */
(function () {
  'use strict';
  const OP = window.OP, bt = document.getElementById('a-tele'); if (!bt) return;
  const C = OP.claves, { api, euros } = OP, { eur0, esc, num, p1, DIAS } = C, DUR = 14000;
  const f = d => d.toLocaleDateString('sv-SE'), nom = l => l.nombre.replace(/^Órale Padre\s*/, '');
  let dlg, E = [], i = 0, reloj = 0, datosT = 0, horaT = 0, candado = null, quieto = false;
  const T = o => o.local.eur + o.uber.eur + o.glovo.eur;
  const barras = (L, hi) => { const m = Math.max(1, ...L.map(x => x[1])); return `<div class="tl-barras">${L.map(([n, v], j) => `<i class="${j === hi ? 'on' : ''}"><u style="height:${v * 82 / m}%"></u>${n}</i>`).join('')}</div>`; };
  const lista = (L, fmt) => { const m = Math.max(1, ...L.map(x => x[1])); return `<ul class="tl-lista">${L.map(([n, v]) => `<li><span>${esc(n)}</span><i><u style="width:${v * 100 / m}%"></u></i><b>${fmt(v)}</b></li>`).join('')}</ul>`; };
  async function escenas() {
    const X = OP.contexto, ids = X.local === '*' ? X.locales.map(l => l.id) : [X.local]; C.locales(X.locales);
    const h0 = new Date(); h0.setHours(0, 0, 0, 0); const [D, hoy] = await Promise.all([C.datos(ids, 28), Promise.all(ids.map(l => api.ticketsEntre(l, h0.toISOString(), new Date(Date.now() + 60000).toISOString()))).then(x => x.flat().filter(t => !t.anulado)).catch(() => [])]);
    const L = [], S = Object.entries(D.serie), ult = S[S.length - 1], M = C.mes(D);
    if (hoy.length) { const v = hoy.reduce((s, t) => s + t.total, 0), H = {}; hoy.forEach(t => { const h = new Date(t.fecha).getHours(); H[h] = (H[h] || 0) + t.total; }); const hs = Object.keys(H).map(Number), a = Math.min(...hs), b = Math.max(...hs), hh = []; for (let x = Math.min(a, b - 3); x <= b; x++) hh.push([x + ' h', H[x] || 0]);
      L.push({ x: 80, h: `<h2>Hoy, en el local</h2><div class="tl-num">${euros(v)}</div><p>${num(hoy.length)} tickets · ticket medio ${euros(Math.round(v / hoy.length))}. Uber y Glovo de hoy llegan mañana.</p>${barras(hh, hh.length - 1)}` }); }
    if (ult && T(ult[1])) { const [k, o] = ult, w = new Date(k + 'T12:00').getDay(), ant = S.filter(([z, y]) => z < k && new Date(z + 'T12:00').getDay() === w && T(y)).slice(-8), m = ant.length ? ant.reduce((s, [, y]) => s + T(y), 0) / ant.length : 0, x = m ? (T(o) - m) * 100 / m : 0;
      L.push({ x: 25, h: `<h2>Ayer, ${DIAS[w]}</h2><div class="tl-num">${euros(T(o))}</div><p>${m ? `Un ${p1(Math.abs(x))} % ${x >= 0 ? 'más' : 'menos'} que un ${DIAS[w]} normal. ` : ''}Local ${eur0(o.local.eur)}, Uber ${eur0(o.uber.eur)} y Glovo ${eur0(o.glovo.eur)}.</p>${barras(S.slice(-14).map(([z, y]) => [+z.slice(8), T(y)]), 13)}` }); }
    if (M.van) { const obj = OP.objetivo ? OP.objetivo.lee(X.local) : 0, q = M.dias - M.van; L.push({ x: 60, h: `<h2>${new Date().toLocaleDateString('es-ES', { month: 'long' }).replace(/^./, c => c.toUpperCase())} va camino de</h2><div class="tl-num">${eur0(M.fin)}</div><p>Van ${eur0(M.hecho)}.${obj ? (M.hecho >= obj ? ` Objetivo de ${eur0(obj)} conseguido.` : q ? ` Para el objetivo de ${eur0(obj)} hacen falta ${eur0((obj - M.hecho) / q)} al día.` : '') : M.prev ? ` El mes pasado se cerró en ${eur0(M.prev)}.` : ''}</p>` }); }
    if (ids.length > 1) { const v = {}; S.slice(-7).forEach(([, o]) => Object.entries(o.porLocal).forEach(([l, z]) => { v[l] = (v[l] || 0) + ['local', 'uber', 'glovo'].reduce((s, c) => s + (z[c] ? z[c].eur : 0), 0); })); const R = X.locales.map(l => [nom(l), v[l.id] || 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]); if (R.length > 1) L.push({ x: 90, h: `<h2>Los locales, últimos 7 días</h2>${lista(R, eur0)}` }); }
    if (D.prods.length > 4) L.push({ x: 15, h: `<h2>Lo más vendido en 28 días</h2>${lista(D.prods.slice().sort((a, b) => b.u - a.u).slice(0, 5).map(o => [o.n, o.u]), v => num(v) + ' uds.')}` });
    const pico = C.hallazgos(D).find(x => x.id === 'pico'); if (pico) L.push({ x: 70, h: `<h2>${pico.titulo}</h2><div class="tl-num">${pico.big}</div><p>${pico.txt}</p>` });
    return L;
  }
  function ver(k) { if (!E.length) return; i = (k + E.length) % E.length; const c = dlg.querySelector('.tl-esc'), n = c.cloneNode(false); n.innerHTML = E[i].h; c.replaceWith(n); dlg.style.setProperty('--tx', E[i].x + '%');
    dlg.querySelector('nav').innerHTML = E.map((_, j) => `<i class="${j < i ? 'ya' : j === i ? 'on' : ''}"></i>`).join(''); clearTimeout(reloj); if (!quieto) reloj = setTimeout(() => ver(i + 1), DUR); }
  async function carga() { try { E = await escenas(); if (!E.length) E = [{ x: 50, h: '<h2>Todavía no hay ventas que enseñar</h2>' }]; if (dlg.open) return true; } catch (e) { console.error(e); if (!E.length) { dlg.querySelector('.tl-esc').innerHTML = '<h2>No han cargado los datos</h2><p>Se vuelve a intentar en unos minutos.</p>'; } } return false; }
  const despierta = async () => { try { if (navigator.wakeLock && !document.hidden) candado = await navigator.wakeLock.request('screen'); } catch (e) {} };
  const hora = () => { dlg.querySelector('time').textContent = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
  function monta() {
    dlg = document.createElement('dialog'); dlg.id = 'tele'; dlg.setAttribute('aria-label', 'Modo tele'); dlg.style.setProperty('--dur', DUR + 'ms');
    dlg.innerHTML = '<div class="tl-cab"><img src="/img/logo.png" alt="Órale Padre"><b></b><time></time></div><div class="tl-esc"><h2>Cargando las cifras…</h2></div><div class="tl-pie"><nav aria-hidden="true"></nav><button type="button" data-tl="ant" aria-label="Escena anterior">‹</button><button type="button" data-tl="par">Parar</button><button type="button" data-tl="sig" aria-label="Escena siguiente">›</button><button type="button" data-tl="fin">Salir</button></div>';
    document.body.append(dlg);
    dlg.onclick = e => { const b = e.target.closest('[data-tl]'); if (!b) return; const a = b.dataset.tl; if (a === 'fin') dlg.close(); if (a === 'ant') ver(i - 1); if (a === 'sig') ver(i + 1);
      if (a === 'par') { quieto = !quieto; dlg.classList.toggle('quieto', quieto); b.textContent = quieto ? 'Seguir' : 'Parar'; clearTimeout(reloj); if (!quieto) ver(i); } };
    dlg.onkeydown = e => { if (e.key === 'ArrowRight') ver(i + 1); if (e.key === 'ArrowLeft') ver(i - 1); };
    dlg.onclose = () => { clearTimeout(reloj); clearInterval(datosT); clearInterval(horaT); if (candado) candado.release().catch(() => {}); candado = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (dlg.open && !document.hidden) despierta(); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && dlg.open) dlg.close(); });
  }
  bt.onclick = async () => { if (!OP.contexto) return; if (!dlg) monta(); const X = OP.contexto; dlg.querySelector('.tl-cab b').textContent = X.local === '*' ? 'Todos los locales' : nom(X.locales.find(l => l.id === X.local) || { nombre: X.local });
    dlg.showModal(); hora(); horaT = setInterval(hora, 5000); try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} despierta(); datosT = setInterval(carga, 300000); if (await carga()) ver(0); };
})();
