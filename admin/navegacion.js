/* ÓRALE PADRE · admin · navegación
   · Menú por grupos que se pliegan (se recuerda en este navegador; el grupo de la sección abierta siempre se ve).
   · Buscador (⌘K / Ctrl+K / tecla «/»): secciones, tareas frecuentes y cambio de local, escribiendo como se habla.
   · Móvil: barra abajo con lo de cada día y «Más», que abre el menú entero. */
(function () {
  'use strict';
  const nav = document.getElementById('a-nav'); if (!nav) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const secDe = a => a.getAttribute('href').slice(1);
  const actual = () => { const h = location.hash.slice(1); return nav.querySelector(`a[href="#${CSS.escape(h)}"]`) ? h : 'panel'; };

  /* ── Grupos ── */
  const grupos = [...nav.querySelectorAll('.lat-g')];
  let plegados = new Set(lee('op-admin-menu', ['local']));
  const pinta = () => grupos.forEach(g => { const suyo = !!g.querySelector(`a[href="#${actual()}"]`); const abierto = suyo || !plegados.has(g.dataset.g);
    g.classList.toggle('plegado', !abierto); g.querySelector('.lat-grupo').setAttribute('aria-expanded', abierto); });
  grupos.forEach(g => { g.querySelector('.lat-grupo').onclick = () => { const k = g.dataset.g; plegados.has(k) ? plegados.delete(k) : plegados.add(k); guarda('op-admin-menu', [...plegados]); pinta(); }; });

  /* ── Menú en el móvil ── */
  const barra = document.getElementById('a-barra'), velo = document.getElementById('a-velo'), mas = document.getElementById('a-mas');
  const menu = on => { document.body.classList.toggle('menu-abierto', on); velo.hidden = !on; mas.setAttribute('aria-expanded', on); };
  mas.onclick = () => menu(!document.body.classList.contains('menu-abierto'));
  velo.onclick = () => menu(false);
  document.getElementById('a-cerrar-menu').onclick = () => menu(false);
  document.getElementById('a-salir-m').onclick = () => document.getElementById('a-salir').click();
  nav.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });

  function marca() {
    const s = actual(), a = nav.querySelector(`a[href="#${s}"]`), nombre = a.querySelector('span').textContent;
    nav.querySelectorAll('a').forEach(x => x === a ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
    let en = false; barra.querySelectorAll('a').forEach(x => { const on = secDe(x) === s; en = en || on; x.classList.toggle('activa', on); });
    mas.classList.toggle('activa', !en);
    document.title = nombre + ' · Órale Padre';
    pinta(); menu(false);
    const L = nav.closest('.lateral'); if (L.scrollHeight > L.clientHeight) { const r = a.getBoundingClientRect(), c = L.getBoundingClientRect(); if (r.bottom > c.bottom - 8 || r.top < c.top + 110) L.scrollTop += r.top - c.top - c.height / 2; }
  }
  addEventListener('hashchange', marca); marca();
  // Los avisos de «pedidos nuevos» también se ven en la barra de abajo y en «Más».
  const copia = () => { const n = document.getElementById('a-nuevos'), b = barra.querySelector('a[href="#pedidos"] em'); if (n && b) { b.hidden = n.hidden; b.textContent = n.textContent; } };
  const nuevos = document.getElementById('a-nuevos'); if (nuevos) { new MutationObserver(copia).observe(nuevos, { attributes: true, childList: true }); copia(); }

  /* ── Buscador ── */
  const CLAVES = { panel: 'inicio portada resumen hoy ventas del dia', recomendaciones: 'consejos mejorar nota ideas', analisis: 'costes meses comision margen', gasto: 'food cost materia prima', merma: 'desperdicio inventario stock', proveedores: 'compras albaranes facturas pedidos makro',
    rentabilidad: 'beneficio cuenta de resultados costes fijos alquiler nominas ebitda punto de equilibrio simulador', resumen: 'iva gestoria excel ticket nif facturacion', pedidos: 'web recogida comandas', informes: 'productos categorias horas camareros', resenas: 'google estrellas opiniones valoraciones',
    delivery: 'uber eats glovo comision anuncios', carta: 'precio foto agotado producto alergenos qr', escandallos: 'receta gramaje coste plato', control: 'caja cierre descuadre arqueo anulaciones efectivo', clientes: 'club telefono fidelidad', promos: 'cupon descuento codigo oferta',
    marketing: 'campañas instagram menu del dia', catering: 'boda evento presupuesto', encasa: 'caja tacos envio 24 48 peninsula', rasca: 'navidad instagram premio sorteo juego email codigo canjear qr', plano: 'mesas sala zonas', local: 'horario telefono abrir cerrar festivo pausar qr mesas', usuarios: 'pin contraseña equipo empleado camarero', reservas: 'mesa telefono' };
  const TAREAS = [['Marcar un producto agotado', '#carta', '', 'sin stock acabado'], ['Cambiar un precio de la carta', '#carta', '', 'subir bajar'], ['Cambiar el horario', '#local', '#l-horario', 'abrir cerrar festivo'], ['Pausar o activar pedidos online', '#local', '#l-acepta', 'parar web recoger'],
    ['Imprimir los QR de las mesas', '#local', '#l-qr-imprimir', 'pegatinas'], ['PIN del equipo para el TPV', '#usuarios', '#eq-pines', 'clave camarero'], ['Contraseña nueva para alguien del equipo', '#usuarios', '#rc-email', 'olvidada clave'],
    ['Excel del mes para la gestoría', '#resumen', '#r-gexcel', 'iva asesoria contabilidad'], ['Crear una promoción', '#promos', '', 'cupon descuento'], ['Ver las reservas de hoy', '#reservas', '', 'mesa']];
  const dlg = document.getElementById('a-busca'), inp = document.getElementById('a-busca-q'), ul = document.getElementById('a-busca-l');
  let R = [], sel = 0, movido = false;
  const caja = document.getElementById('a-busca-r'), P = window.OP.pregunta; let nP = 0, tP = 0;
  // Encima de la lista: la respuesta si es una pregunta de ventas, o ejemplos si aún no se ha escrito nada.
  function responde() { const n = ++nP, txt = inp.value.trim(); clearTimeout(tP); if (!P) return; if (!txt) { caja.innerHTML = P.ejemplos(); return; } const q = P.entiende(txt); if (!q) { caja.innerHTML = ''; return; }
    if (!caja.querySelector('.pr')) caja.innerHTML = '<div class="pr cargando"><small>Buscando en tus ventas…</small></div>';
    tP = setTimeout(async () => { let h; try { h = await P.responde(q); } catch (e) { console.error(e); h = '<div class="pr"><small>No se ha podido calcular</small><p>Los datos no han cargado. Prueba otra vez en un momento.</p></div>'; } if (n === nP) caja.innerHTML = h; }, 160); }
  caja.onclick = e => { const b = e.target.closest('[data-ej]'); if (b) { inp.value = b.textContent; lista(); inp.focus(); return; } if (e.target.closest('a')) dlg.close(); };
  function lista() {
    const q = plano(inp.value).trim().split(/\s+/).filter(Boolean);
    const S = [...nav.querySelectorAll('a')].map(a => ({ t: a.querySelector('span').textContent, sub: a.closest('.lat-g').querySelector('.lat-grupo span').textContent, ico: a.querySelector('svg').outerHTML, href: a.getAttribute('href'), k: CLAVES[secDe(a)] || '' }));
    const T = TAREAS.map(([t, href, foco, k]) => ({ t, sub: 'Tarea', ico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>', href, foco, k }));
    const L = [...document.querySelectorAll('#a-locales option')].map(o => ({ t: 'Ver ' + o.textContent, sub: 'Cambiar de local', ico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z"/></svg>', local: o.value, k: 'local cambiar' }));
    const punt = x => { const t = plano(x.t), k = plano(x.k); let p = 0; for (const w of q) { const i = (' ' + t).indexOf(' ' + w); if (i === 0) p += 5; else if (i > 0) p += 4; else if ((' ' + k).includes(' ' + w)) p += 2; else if (t.includes(w)) p += 1; else return 0; } return p; };
    R = q.length ? [...S, ...T, ...L].map(x => ({ x, p: punt(x) })).filter(o => o.p).sort((a, b) => b.p - a.p).slice(0, 9).map(o => o.x) : [...T.slice(0, 6), ...S.slice(0, 5)];
    sel = 0; movido = false; responde();
    ul.innerHTML = R.length ? R.map((x, i) => `<li role="option" id="a-b-${i}" data-i="${i}" aria-selected="${!i}">${x.ico}<span>${esc(x.t)}</span><small>${esc(x.sub)}</small></li>`).join('') : (P && P.entiende(inp.value) ? '' : `<li class="vacio">No hay nada con «${esc(inp.value)}». Prueba con «precio», «horario» o pregunta «ventas de ayer».</li>`);
    inp.setAttribute('aria-activedescendant', R.length ? 'a-b-0' : '');
  }
  const mueve = n => { if (!R.length) return; movido = true; sel = (sel + n + R.length) % R.length; [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); ul.children[sel].scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', 'a-b-' + sel); };
  function abre(x) {
    if (!x) return; dlg.close(); menu(false);
    if (x.local != null) { const s = document.getElementById('a-locales'); if (s.value !== x.local) { s.value = x.local; s.dispatchEvent(new Event('change')); } return; }
    window.OP.irA(x.href, x.foco);
  }
  const busca = () => { if (dlg.open || document.getElementById('vista-app').hidden) return; inp.value = ''; lista(); dlg.showModal(); inp.focus(); };
  inp.oninput = lista;
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); mueve(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); mueve(-1); } else if (e.key === 'Enter') { e.preventDefault(); const a = !movido && caja.querySelector('.pr a'); if (a) a.click(); else if (movido || !(P && P.entiende(inp.value))) abre(R[sel]); } };
  ul.onclick = e => { const li = e.target.closest('[data-i]'); if (li) abre(R[+li.dataset.i]); };
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  document.querySelectorAll('[data-buscar]').forEach(b => { b.onclick = busca; });
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelectorAll('[data-buscar] kbd').forEach(k => { k.textContent = 'Ctrl K'; });
  addEventListener('keydown', e => {
    const esc_ = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target || {}).isContentEditable;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) busca(); }
    else if (e.key === '/' && !esc_ && !document.querySelector('dialog[open]')) { e.preventDefault(); busca(); }
    else if (e.key === 'Escape') menu(false);
  });
})();
