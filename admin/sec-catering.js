/* ÓRALE PADRE · admin · Catering
   Presupuestos de eventos con la misma tarifa que la web /catering, pero viendo por dentro el coste
   (comida según escandallo, personal, desplazamiento), el margen y el precio por invitado.
   Seguimiento de cada presupuesto (borrador → enviado → aceptado → hecho / perdido), peticiones que
   llegan de la web (si está activado 73-catering-admin) y guía para preparar cada evento.
   Los presupuestos se guardan en admin_docs (tipo 'catering'), sólo encargados. */
(function () {
  'use strict';
  const { api, euros, mensajeError } = window.OP;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pc = (a, b) => b ? a * 100 / b : 0;
  const e2 = n => Math.round(n * 100);   // € → céntimos

  // Misma tarifa que /catering/index.html (CONFIG). Con IVA. Si se cambia allí, cambiarla aquí.
  const T = {
    precios: { llevar: { tacos: 2.60, mitades: 4.90, burritos: 9.50, nachos: 5.90 }, directo: { tacos: 2.90, mitades: 5.20, burritos: 9.90, nachos: 5.90 } },
    carga: { tacos: 1, mitades: 1.5, burritos: 2.5 }, equipo: [{ hasta: 150, personas: 1, puesto: 140 }, { hasta: Infinity, personas: 2, puesto: 220 }],
    horaExtraPersona: 25, plusNoche: { directo: 80, llevar: 40 }, entrega: 30, minimo: { directo: 450, llevar: 150 }, nachosCada: 4,
    bebidas: { no: ['Sin bebida', 0], refrescos: ['Pack refrescos', 3.50], cervezas: ['Pack cerveza y Jarritos', 5.90], fiesta: ['Pack fiesta mexicana', 10.90] },
    racion: { tacos: { coctel: 3, recena: 2, cena: 4 }, mitades: { coctel: 2, recena: 1, cena: 2 }, burritos: { coctel: 1, recena: 1, cena: 1 } },
  };
  // Costes por unidad (sin IVA) por defecto; se afinan con los escandallos si casan los nombres.
  const COSTE = { tacos: 0.85, mitades: 1.55, burritos: 3.00, nachos: 1.70, bebidaPct: 38, horaPersonal: 15, km: 0.30 };
  const ESTADOS = { borrador: ['Borrador', 'gris'], enviado: ['Enviado', 'azul'], aceptado: ['Aceptado', 'verde'], hecho: ['Hecho', 'verde'], perdido: ['Perdido', 'rojo'] };
  const NOMBRE = { tacos: 'tacos', mitades: 'medios burritos', burritos: 'burritos', nachos: 'raciones de nachos' };

  let LOCAL, LOCALES = [], LISTA = null, PET = undefined, ED = null, costesEsc = null;
  const localDoc = () => LOCAL === '*' ? (LOCALES[0] || {}).id : LOCAL;

  async function cargaCostes() {
    if (costesEsc) return; costesEsc = {};
    try { const l = await api.costesEscandallo(); const med = re => { const v = (l || []).filter(x => re.test(x.nombre)).map(x => x.coste).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length / 100 : null; };
      const b = med(/dolores|chancho|pollo padre|juarez|brasa/i); if (b) { costesEsc.burritos = b; costesEsc.mitades = b * 0.55; }
      const t = med(/^taco/i); if (t) costesEsc.tacos = t; const n = med(/nacho/i); if (n) costesEsc.nachos = n; } catch (e) {}
  }
  const cu = k => (costesEsc && costesEsc[k]) || COSTE[k];

  async function cargar() {
    $('#ct-error').hidden = true;
    try {
      await cargaCostes();
      if (!LISTA) { LISTA = []; await Promise.all((LOCAL === '*' ? LOCALES.map(l => l.id) : [LOCAL]).map(async id => LISTA.push(...await api.docs(id, 'catering').catch(() => [])))); }
      if (PET === undefined) PET = await api.cateringPeticiones().catch(() => null);
    } catch (ex) { $('#ct-error').textContent = mensajeError(ex); $('#ct-error').hidden = false; }
    ED ? editor() : lista();
  }

  /* ── Cálculo de un presupuesto ── */
  function calcula(d) {
    const P = T.precios[d.formato]; const L = []; let comida = 0, costeC = 0, carga = 0;
    ['tacos', 'mitades', 'burritos', 'nachos'].forEach(k => { const n = +d.uds[k] || 0; if (!n) return; const pr = d.precios && d.precios[k] != null ? +d.precios[k] : P[k];
      L.push([`${n} ${NOMBRE[k]}`, n * pr, n * cu(k)]); comida += n * pr; costeC += n * cu(k); carga += n * (T.carga[k] || 0); });
    const beb = T.bebidas[d.bebida] || T.bebidas.no; let bebida = 0, costeB = 0;
    if (d.bebida !== 'no') { bebida = beb[1] * d.invitados; costeB = bebida / 1.1 * COSTE.bebidaPct / 100; L.push([`${beb[0]} · ${d.invitados} personas`, bebida, costeB]); }
    let equipo = 0, personas = 0, costeP = 0;
    if (d.formato === 'directo') { const eq = T.equipo.find(x => carga <= x.hasta); personas = eq.personas; equipo = eq.puesto + (+d.horasExtra || 0) * T.horaExtraPersona * personas;
      L.push([`Equipo y montaje · ${personas} ${personas === 1 ? 'persona' : 'personas'} · ${2 + (+d.horasExtra || 0)} h`, equipo, 0]); }
    else if (d.entrega) { equipo = T.entrega; L.push(['Entrega (hasta 25 km)', T.entrega, 0]); personas = 1; }
    if (d.noche) { const pn = T.plusNoche[d.formato]; equipo += pn; L.push(['Plus de horario nocturno', pn, 0]); }
    const extra = (d.extras || []).filter(x => x.nombre && +x.importe); extra.forEach(x => L.push([x.nombre, +x.importe, (+x.coste || 0)]));
    const horas = d.formato === 'directo' ? 2 + (+d.horasExtra || 0) + 2 : (d.entrega ? 1.5 : 0);   // + montaje, desmontaje y viaje
    costeP = personas * horas * (+d.costeHora || COSTE.horaPersonal);
    const costeKm = (d.formato === 'directo' || d.entrega) ? (+d.km || 0) * 2 * COSTE.km : 0;
    let total = L.reduce((s, x) => s + x[1], 0); const min = T.minimo[d.formato]; let ajusteMin = 0;
    if (total < min) { ajusteMin = min - total; L.push([`Hasta el mínimo de ${d.formato === 'directo' ? 'en directo' : 'para llevar'}`, ajusteMin, 0]); total = min; }
    if (d.descuento) { const ds = total * (+d.descuento) / 100; L.push([`Descuento ${p1(+d.descuento)} %`, -ds, 0]); total -= ds; }
    const base = total / 1.1; const coste = costeC + costeB + costeP + costeKm + extra.reduce((s, x) => s + (+x.coste || 0), 0);
    return { L, total, base, coste, costeC, costeB, costeP, costeKm, margen: base - coste, mPct: pc(base - coste, base), pp: d.invitados ? total / d.invitados : 0, personas, carga, comida, bebida };
  }
  const nuevo = () => ({ cliente: '', contacto: '', evento: 'Empresa', fecha: '', hora: '14:00', lugar: '', km: 10, invitados: 30, formato: 'llevar', momento: 'cena', producto: 'burritos',
    uds: { tacos: 0, mitades: 0, burritos: 30, nachos: 8 }, bebida: 'refrescos', entrega: true, horasExtra: 0, noche: false, descuento: 0, extras: [], costeHora: COSTE.horaPersonal, notas: '', estado: 'borrador' });

  /* ── Lista y seguimiento ── */
  function lista() {
    const hoy = new Date().toLocaleDateString('sv-SE');
    const filas = LISTA.map(d => ({ d, x: d.datos || {}, c: calcula({ ...nuevo(), ...(d.datos || {}) }) })).sort((a, b) => String(a.x.fecha || '9').localeCompare(String(b.x.fecha || '9')));
    const abiertos = filas.filter(f => ['borrador', 'enviado'].includes(f.x.estado)), ganados = filas.filter(f => ['aceptado', 'hecho'].includes(f.x.estado)), perdidos = filas.filter(f => f.x.estado === 'perdido');
    const sum = a => a.reduce((s, f) => s + f.c.total, 0);
    const k = (cls, t, v, s) => `<div class="pk ${cls}"><small>${t}</small><b>${v}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    const prox = ganados.filter(f => f.x.fecha >= hoy);
    let html = `<div class="pks">${k('pk-hero', 'En negociación', euros(e2(sum(abiertos))), `${abiertos.length} presupuestos abiertos`)}
      ${k('', 'Ganados', euros(e2(sum(ganados))), `${ganados.length} eventos · margen medio ${ganados.length ? p1(ganados.reduce((s, f) => s + f.c.mPct, 0) / ganados.length) + ' %' : '—'}`)}
      ${k('', 'Tasa de cierre', ganados.length + perdidos.length ? Math.round(pc(ganados.length, ganados.length + perdidos.length)) + ' %' : '—', 'Ganados frente a ganados + perdidos')}
      ${k('', 'Próximo evento', prox[0] ? new Date(prox[0].x.fecha + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '—', prox[0] ? esc(`${prox[0].x.evento} · ${prox[0].x.invitados} invitados`) : 'Ninguno confirmado')}</div>`;
    html += `<div class="panel"><div class="panel-cab"><h2>Presupuestos</h2></div>${filas.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Evento</th><th>Fecha</th><th class="num">Invitados</th><th>Formato</th><th class="num">Total</th><th class="num">€/invitado</th><th class="num">Margen</th><th>Estado</th><th></th></tr></thead><tbody>
      ${filas.map(({ d, x, c }) => `<tr><td><b>${esc(d.titulo || x.evento)}</b><small>${esc(x.cliente || '')}${x.lugar ? ' · ' + esc(x.lugar) : ''}</small></td><td>${x.fecha ? new Date(x.fecha + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</td>
        <td class="num">${x.invitados}</td><td>${x.formato === 'directo' ? 'En directo' : 'Para llevar'}</td><td class="num"><b>${euros(e2(c.total))}</b></td><td class="num">${euros(e2(c.pp))}</td>
        <td class="num"><span class="tag ${c.mPct >= 45 ? 'verde' : c.mPct >= 35 ? 'oro' : 'rojo'}">${p1(c.mPct)} %</span></td>
        <td><select data-ctestado="${esc(d.id)}" class="ct-estado">${Object.entries(ESTADOS).map(([v, [n]]) => `<option value="${v}"${x.estado === v ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
        <td class="ct-acc"><button class="b b-mini" type="button" data-ctabre="${esc(d.id)}">Abrir</button><button class="b b-mini" type="button" data-ctimprime="${esc(d.id)}">Imprimir</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="nota">Todavía no hay presupuestos. Pulsa «+ Nuevo presupuesto» o conviértelo desde una petición de la web.</p>'}</div>`;
    // Peticiones de la web
    html += `<div class="panel"><div class="panel-cab"><h2>Peticiones desde la web</h2><a class="b b-mini" href="/catering/" target="_blank" rel="noopener">Ver la página</a></div>${PET === null
      ? '<p class="nota">Las peticiones de oralepadre.com/catering llegan por email a orale.padre.food@gmail.com. Para verlas aquí y marcarlas como contestadas hay que activar un permiso para encargados (SQL 73, pendiente de tu visto bueno).</p>'
      : PET.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Recibida</th><th>Evento</th><th>Fecha</th><th class="num">Invitados</th><th class="num">Su cálculo</th><th>Estado</th><th></th></tr></thead><tbody>${PET.map(p => `<tr><td>${new Date(p.creado).toLocaleDateString('es-ES')}</td>
        <td><b>${esc(p.evento || '')}</b><small>${esc(p.nombre)} · ${esc(p.lugar)}</small></td><td>${new Date(p.fecha_evento + 'T12:00').toLocaleDateString('es-ES')}</td><td class="num">${p.invitados || '—'}</td><td class="num">${p.total_cent ? euros(p.total_cent) : '—'}</td>
        <td><select data-ctpet="${esc(p.id)}">${['nueva', 'contestada', 'reservada', 'descartada'].map(v => `<option${p.estado === v ? ' selected' : ''}>${v}</option>`).join('')}</select></td><td><button class="b b-mini" type="button" data-ctdesde="${esc(p.id)}">Hacer presupuesto</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="nota">No hay peticiones en el último año.</p>'}</div>`;
    html += guia();
    $('#ct-cuerpo').innerHTML = html;
  }

  function guia() {
    const b = (t, l) => `<div class="mk-tipo"><b>${t}</b><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
    return `<div class="panel"><h2>Guía para cada evento</h2><div class="mk-tipos">
      ${b('Cantidades por persona', ['Tacos: 3 en cóctel, 4 en comida/cena, 2 en recena.', 'Burritos: 1 entero en comida; 1–2 mitades en cóctel.', 'Nachos: 1 ración cada 4 personas.', 'Bebida: 2 por persona en 2 h (3 si hay calor o es fiesta).'])}
      ${b('Condiciones que protegen', ['Señal del 30–50 % para reservar la fecha; resto 7 días antes.', 'Número final de invitados 72 h antes; se cobra ese mínimo.', 'Cancelación: señal no reembolsable a menos de 15 días.', 'Alérgenos: pedir la lista con el nº final; marcar bandejas.'])}
      ${b('Logística (checklist)', ['Confirmar acceso, enchufes/gas y dónde se monta el puesto.', 'Lista de carga: plancha, gas de repuesto, neveras, hielo, servilletas, bolsas de basura.', 'Producción el mismo día; transporte en isotermo (< 2 h hasta servir).', 'Fotos y vídeo del evento (con permiso): contenido para redes y la web.'])}
      ${b('Vender más (y mejor)', ['Ofrece siempre el pack de bebida: es el de más margen.', 'Para empresas: factura y menú cerrado repetible cada mes.', 'Bodas: recena de tacos a las 00:30 es el formato que más se pide.', 'Pide reseña en Google 2 días después y ofrece repetir con un 5 %.'])}
    </div><p class="nota">Costes que usa el cálculo (sin IVA): taco ${euros(e2(cu('tacos')))}, medio burrito ${euros(e2(cu('mitades')))}, burrito ${euros(e2(cu('burritos')))}, nachos ${euros(e2(cu('nachos')))}${costesEsc && Object.keys(costesEsc).length ? ' (según escandallos)' : ' (estimados)'}; bebida al ${COSTE.bebidaPct} % de su precio; personal ${euros(e2(COSTE.horaPersonal))}/h con Seguridad Social; ${euros(e2(COSTE.km))}/km.</p></div>`;
  }

  /* ── Editor ── */
  function editor() {
    const d = ED.datos; const c = calcula(d);
    const campo = (n, l, inp) => `<label>${l}${inp}</label>`;
    const num = (n, v, extra = '') => `<input type="number" data-ct="${n}" value="${esc(v)}" ${extra}>`;
    const txt = (n, v, extra = '') => `<input data-ct="${n}" value="${esc(v)}" ${extra}>`;
    const sel = (n, v, ops) => `<select data-ct="${n}">${ops.map(([k, t]) => `<option value="${k}"${String(v) === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const rac = T.racion[d.producto] && T.racion[d.producto][d.momento];
    $('#ct-cuerpo').innerHTML = `<div class="ct-editor"><div class="panel">
      <div class="panel-cab"><h2>${ED.id ? 'Presupuesto' : 'Nuevo presupuesto'}</h2><div class="cab-acc"><button class="b" type="button" id="ct-volver">‹ Volver</button>${ED.id ? '<button class="b b-mal b-mini" type="button" id="ct-borrar">Borrar</button>' : ''}</div></div>
      <h3 class="ct-h">El evento</h3><div class="rt-campos">
        ${campo('', 'Cliente', txt('cliente', d.cliente, 'placeholder="Nombre o empresa"'))}${campo('', 'Contacto', txt('contacto', d.contacto, 'placeholder="Teléfono o email"'))}
        ${campo('', 'Tipo de evento', sel('evento', d.evento, ['Empresa', 'Boda', 'Cumpleaños', 'Comunión', 'Fiesta privada', 'Festival', 'Otro'].map(x => [x, x])))}
        ${campo('', 'Fecha', `<input type="date" data-ct="fecha" value="${esc(d.fecha)}">`)}${campo('', 'Hora', `<input type="time" data-ct="hora" value="${esc(d.hora)}">`)}
        ${campo('', 'Lugar', txt('lugar', d.lugar, 'placeholder="Finca, oficina…"'))}${campo('', 'Km desde el local (ida)', num('km', d.km, 'min="0" step="1"'))}
        ${campo('', 'Invitados', num('invitados', d.invitados, 'min="1" step="1"'))}
        ${campo('', 'Formato', sel('formato', d.formato, [['llevar', 'Para llevar (bandejas)'], ['directo', 'En directo (puesto con plancha)']]))}
        ${campo('', 'Momento', sel('momento', d.momento, [['coctel', 'Cóctel'], ['cena', 'Comida o cena'], ['recena', 'Recena']]))}</div>
      <h3 class="ct-h">Comida <button class="b b-mini" type="button" id="ct-racion">Calcular por invitados</button></h3>
      <p class="nota">${rac ? `Ración habitual: ${rac} ${NOMBRE[d.producto]} por persona en ${({ coctel: 'cóctel', cena: 'comida o cena', recena: 'recena' })[d.momento]}.` : ''} Principal para el cálculo: ${sel('producto', d.producto, [['tacos', 'Tacos'], ['mitades', 'Medios burritos'], ['burritos', 'Burritos']])}</p>
      <div class="rt-campos">${['tacos', 'mitades', 'burritos', 'nachos'].map(k => campo('', `${NOMBRE[k].charAt(0).toUpperCase() + NOMBRE[k].slice(1)} <small>${euros(e2(T.precios[d.formato][k]))} · coste ${euros(e2(cu(k)))}</small>`, num('uds.' + k, d.uds[k] || 0, 'min="0" step="1"'))).join('')}</div>
      <h3 class="ct-h">Bebida, servicio y extras</h3><div class="rt-campos">
        ${campo('', 'Bebida', sel('bebida', d.bebida, Object.entries(T.bebidas).map(([k, [n, p]]) => [k, p ? `${n} · ${euros(e2(p))}/persona` : n])))}
        ${d.formato === 'directo' ? campo('', 'Horas extra de servicio', num('horasExtra', d.horasExtra, 'min="0" max="6" step="1"')) : campo('', 'Entrega', sel('entrega', d.entrega ? '1' : '', [['1', `Sí (${euros(e2(T.entrega))})`], ['', 'Recogen ellos']]))}
        ${campo('', 'Horario nocturno', sel('noche', d.noche ? '1' : '', [['', 'No'], ['1', `Sí (+${euros(e2(T.plusNoche[d.formato]))})`]]))}
        ${campo('', 'Descuento %', num('descuento', d.descuento, 'min="0" max="30" step="1"'))}
        ${campo('', 'Coste hora de personal', num('costeHora', d.costeHora, 'min="0" step="0.5"'))}</div>
      <div class="ct-extras">${(d.extras || []).map((x, i) => `<div class="fila-form"><input data-ctx="${i}.nombre" value="${esc(x.nombre)}" placeholder="Extra (personalización, postre, camarero…)"><input type="number" step="1" data-ctx="${i}.importe" value="${esc(x.importe)}" placeholder="Precio €"><input type="number" step="1" data-ctx="${i}.coste" value="${esc(x.coste)}" placeholder="Coste €"><button class="b b-mini" type="button" data-ctxdel="${i}">Quitar</button></div>`).join('')}
        <button class="b b-mini" type="button" id="ct-extra">+ Añadir extra</button></div>
      <h3 class="ct-h">Notas</h3><textarea data-ct="notas" rows="3" placeholder="Alérgenos, montaje, contacto el día del evento…">${esc(d.notas)}</textarea>
    </div>
    <aside class="panel ct-resumen"><h2>Resultado</h2>
      <ul class="ct-lineas">${c.L.map(([n, v]) => `<li><span>${esc(n)}</span><b>${euros(e2(v))}</b></li>`).join('')}</ul>
      <div class="ct-total"><span>Total (IVA incl.)</span><b>${euros(e2(c.total))}</b></div>
      <p class="nota">${euros(e2(c.pp))} por invitado · base ${euros(e2(c.base))}</p>
      <div class="ct-costes"><div><span>Comida</span><b>${euros(e2(c.costeC))}</b></div><div><span>Bebida</span><b>${euros(e2(c.costeB))}</b></div><div><span>Personal${c.personas ? ` (${c.personas})` : ''}</span><b>${euros(e2(c.costeP))}</b></div><div><span>Desplazamiento</span><b>${euros(e2(c.costeKm))}</b></div></div>
      <div class="ct-margen ${c.mPct >= 45 ? 'bien' : c.mPct >= 35 ? 'ojo' : 'mal'}"><span>Margen</span><b>${euros(e2(c.margen))}</b><em>${p1(c.mPct)} % de la base</em></div>
      <p class="nota">${c.mPct >= 45 ? 'Buen margen para un evento: cubre imprevistos y la estructura del local.' : c.mPct >= 35 ? 'Margen justo: revisa si cabe un pack de bebida o nachos, o quita el descuento.' : 'Margen bajo: con este precio el evento apenas deja dinero. Sube unidades/precio o cobra la entrega/equipo.'}
        ${d.bebida === 'no' ? ' <b>Ofrece el pack de bebida:</b> es lo que más margen deja.' : ''}</p>
      ${campo('', 'Estado', sel('estado', d.estado, Object.entries(ESTADOS).map(([k, [n]]) => [k, n])))}
      <div class="cab-acc"><button class="b b-ok" type="button" id="ct-guardar">Guardar</button><button class="b" type="button" id="ct-imprimir">Imprimir para el cliente</button></div>
    </aside></div>`;
  }

  function imprime(d, titulo) {
    const c = calcula({ ...nuevo(), ...d });
    const w = window.open('', '_blank'); if (!w) { alert('Permite las ventanas emergentes para imprimir.'); return; }
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Presupuesto ${esc(titulo)}</title><style>
      body{font:14px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#241A1C;max-width:720px;margin:32px auto;padding:0 24px}
      header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #7C2430;padding-bottom:12px}h1{font-size:24px;margin:0;color:#7C2430}
      table{width:100%;border-collapse:collapse;margin:18px 0}td{padding:8px 0;border-bottom:1px solid #eee}td:last-child{text-align:right;white-space:nowrap}
      .tot td{font-size:18px;font-weight:800;border-top:2px solid #241A1C;border-bottom:0}.k{color:#7A6A6D;font-size:12px;text-transform:uppercase;letter-spacing:.08em}
      .dat{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-top:16px}ul{padding-left:18px;color:#574548}footer{margin-top:28px;font-size:12px;color:#7A6A6D}
      @media print{body{margin:0}}</style></head><body>
      <header><div><div class="k">Presupuesto de catering</div><h1>${esc(titulo)}</h1></div><img src="${location.origin}/img/logo-tinta.png" alt="Órale Padre" width="90"></header>
      <div class="dat"><div><span class="k">Cliente</span><br>${esc(d.cliente || '—')}</div><div><span class="k">Fecha</span><br>${d.fecha ? new Date(d.fecha + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—'} · ${esc(d.hora || '')}</div>
        <div><span class="k">Lugar</span><br>${esc(d.lugar || '—')}</div><div><span class="k">Invitados · formato</span><br>${d.invitados} · ${d.formato === 'directo' ? 'en directo, con puesto y plancha' : 'para llevar, en bandejas'}</div></div>
      <table>${c.L.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${euros(e2(v))}</td></tr>`).join('')}<tr class="tot"><td>Total (IVA incluido)</td><td>${euros(e2(c.total))}</td></tr></table>
      <p>${euros(e2(c.pp))} por invitado.</p>
      <ul><li>Para reservar la fecha: señal del 30 %. El resto, 7 días antes del evento.</li><li>Número final de invitados, 72 horas antes.</li><li>Avísanos de alergias e intolerancias: preparamos y marcamos las bandejas.</li><li>Presupuesto válido 15 días.</li></ul>
      <footer>Órale Padre · orale.padre.food@gmail.com · 661 018 380 · oralepadre.com/catering</footer>
      <script>setTimeout(function(){print()},400)<\/script></body></html>`);
    w.document.close();
  }

  // ── Eventos ──
  const sec = () => document.querySelector('[data-sec="catering"]');
  $('#ct-nuevo').onclick = () => { ED = { id: null, datos: nuevo() }; editor(); window.scrollTo(0, 0); };
  document.addEventListener('input', e => {
    if (!sec() || !sec().contains(e.target) || !ED) return;
    const k = e.target.dataset.ct, x = e.target.dataset.ctx;
    if (k) { const v = e.target.type === 'number' ? (e.target.value === '' ? 0 : +e.target.value) : e.target.value;
      if (k.startsWith('uds.')) ED.datos.uds[k.slice(4)] = v; else if (k === 'entrega' || k === 'noche') ED.datos[k] = !!v; else ED.datos[k] = v; }
    if (x) { const [i, c] = x.split('.'); ED.datos.extras[+i][c] = e.target.value; }
    if (e.target.tagName === 'SELECT' || e.type === 'input') refresca(e.target);
  });
  let rf; function refresca(el) {   // repinta sin perder el foco del campo que se está escribiendo
    clearTimeout(rf); rf = setTimeout(() => { const sel = el && (el.dataset.ct ? `[data-ct="${el.dataset.ct}"]` : el.dataset.ctx ? `[data-ctx="${el.dataset.ctx}"]` : null); const pos = el && el.selectionStart;
      const y = window.scrollY; editor(); window.scrollTo(0, y); if (sel) { const n = document.querySelector(sel); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) {} } } }, el && el.tagName === 'SELECT' ? 0 : 350);
  }
  document.addEventListener('change', async e => {
    if (!sec() || !sec().contains(e.target)) return;
    const st = e.target.dataset.ctestado; if (st) { const d = LISTA.find(x => x.id === st); if (!d) return; try { const r = await api.guardarDoc({ ...d, datos: { ...d.datos, estado: e.target.value } }); Object.assign(d, r); lista(); } catch (ex) { alert(mensajeError(ex)); } return; }
    const pt = e.target.dataset.ctpet; if (pt) { try { await api.cateringEstado(pt, e.target.value); } catch (ex) { alert(mensajeError(ex)); } }
  });
  document.addEventListener('click', async e => {
    if (!sec() || !e.target.closest || !sec().contains(e.target)) return;
    if (e.target.closest('#ct-volver')) { ED = null; lista(); return; }
    if (e.target.closest('#ct-extra')) { ED.datos.extras = ED.datos.extras || []; ED.datos.extras.push({ nombre: '', importe: '', coste: '' }); editor(); return; }
    const xd = e.target.closest('[data-ctxdel]'); if (xd) { ED.datos.extras.splice(+xd.dataset.ctxdel, 1); editor(); return; }
    if (e.target.closest('#ct-racion')) { const d = ED.datos; const r = (T.racion[d.producto] || {})[d.momento] || 1; ['tacos', 'mitades', 'burritos'].forEach(k => d.uds[k] = 0); d.uds[d.producto] = d.invitados * r; d.uds.nachos = Math.ceil(d.invitados / T.nachosCada); editor(); return; }
    if (e.target.closest('#ct-guardar')) { const d = ED.datos; const titulo = `${d.evento}${d.cliente ? ' · ' + d.cliente : ''}${d.fecha ? ' · ' + new Date(d.fecha + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : ''}`;
      try { const r = await api.guardarDoc({ id: ED.id, local: ED.local || localDoc(), tipo: 'catering', titulo, datos: d }); LISTA = LISTA.filter(x => x.id !== r.id); LISTA.push(r); ED = null; lista(); } catch (ex) { alert(mensajeError(ex)); } return; }
    if (e.target.closest('#ct-imprimir')) { imprime(ED.datos, `${ED.datos.evento}${ED.datos.cliente ? ' · ' + ED.datos.cliente : ''}`); return; }
    if (e.target.closest('#ct-borrar')) { if (!confirm('¿Borrar este presupuesto?')) return; try { await api.borrarDoc(ED.id); LISTA = LISTA.filter(x => x.id !== ED.id); ED = null; lista(); } catch (ex) { alert(mensajeError(ex)); } return; }
    const ab = e.target.closest('[data-ctabre]'); if (ab) { const d = LISTA.find(x => x.id === ab.dataset.ctabre); ED = { id: d.id, local: d.local, datos: { ...nuevo(), ...d.datos } }; editor(); window.scrollTo(0, 0); return; }
    const im = e.target.closest('[data-ctimprime]'); if (im) { const d = LISTA.find(x => x.id === im.dataset.ctimprime); imprime({ ...nuevo(), ...d.datos }, d.titulo); return; }
    const de = e.target.closest('[data-ctdesde]'); if (de) { const p = (PET || []).find(x => x.id === de.dataset.ctdesde); if (!p) return; const dd = p.datos || {};
      ED = { id: null, datos: { ...nuevo(), cliente: p.nombre, contacto: p.telefono || p.email, evento: p.evento || 'Otro', fecha: p.fecha_evento, lugar: p.lugar, invitados: p.invitados || 30, formato: p.formato || 'llevar',
        producto: dd.producto || 'tacos', momento: dd.momento || 'cena', hora: dd.hora || '14:00', bebida: dd.bebida || 'no', notas: (p.mensaje || '') + (p.resumen ? '\n\nLo que vio en la web:\n' + p.resumen : '') } };
      ED.datos.uds = { tacos: 0, mitades: 0, burritos: 0, nachos: dd.nachos ? Math.ceil(ED.datos.invitados / T.nachosCada) : 0 }; ED.datos.uds[ED.datos.producto] = (dd.uds || (T.racion[ED.datos.producto] || {})[ED.datos.momento] || 1) * ED.datos.invitados;
      editor(); window.scrollTo(0, 0); }
  });

  window.ADMIN = window.ADMIN || {};
  window.ADMIN.catering = { todos: true, async init(l, locales) { LOCAL = l; LOCALES = locales || []; await cargar(); }, mostrar: () => cargar() };
})();
