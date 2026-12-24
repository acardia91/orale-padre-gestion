/* ÓRALE PADRE · impresión en térmica de 80 mm (TPV y comandas).
   OP.imprimir(html) pinta en #ticket y:
   · "Navegador": lanza la impresión del navegador (con Chrome --kiosk-printing sale directo).
   · "RawBT" (tablet Android con la app RawBT y la impresora por Bluetooth/USB/red):
     convierte el ticket a ESC/POS y se lo pasa a RawBT, sin diálogo.
   · "Epson por red" (TM-m30III y otras Epson con ePOS): el mismo ESC/POS va directo
     del navegador a la impresora (https://IP/cgi-bin/epos/service.cgi). Sirve en
     iPad, ordenador o cualquier tablet de la misma red. La primera vez hay que abrir
     https://IP y aceptar el aviso del certificado de la impresora.
   Se elige en cada tablet con el botón 🖨 (OP.ajustesImpresora). */
(function () {
  'use strict';
  const { euros } = window.OP;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = d => new Date(d).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const css = document.createElement('style');
  const cssTicket = () => `
    #ticket{display:none}
    #dlg-impresora input[type=radio],#dlg-impresora input[type=checkbox]{width:20px;height:20px;min-width:20px;padding:0;margin:1px 0 0;flex:none;accent-color:#7C2430}
    #dlg-impresora{max-height:92dvh;overflow:auto}
    #dlg-impresora label{font-weight:500;color:inherit}
    #dlg-impresora [hidden]{display:none!important}
    .imp-mal{background:#fde2e2!important;color:#7C2430!important;box-shadow:inset 0 0 0 3px #c0392b!important;animation:imp-mal 1.2s ease-in-out infinite alternate}
    @keyframes imp-mal{to{box-shadow:inset 0 0 0 3px rgba(192,57,43,.25)}}
    @media print{
      @page{size:${papel()}mm auto;margin:0}
      html,body{background:#fff!important;color:#000!important;padding:0!important;margin:0!important}
      body > *:not(#ticket){display:none!important}
      #ticket{display:block!important;width:${papel() === '58' ? 48 : 72}mm;margin:0 auto;padding:3mm 0 6mm;font:11pt/1.3 Arial,Helvetica,sans-serif;color:#000}
      #ticket .c{text-align:center}
      #ticket .g{font-size:15pt;font-weight:800}
      #ticket .num{font-size:38pt;font-weight:800;line-height:1}
      #ticket hr{border:0;border-top:1px dashed #000;margin:2mm 0}
      #ticket .l{display:flex;justify-content:space-between;gap:2mm}
      #ticket .op{padding-left:5mm;font-size:10pt}
      #ticket .nota{padding-left:5mm;font-weight:800}
      #ticket .tot{font-size:14pt;font-weight:800}
      #ticket .k{font-size:17pt;font-weight:800;line-height:1.25;margin-top:1mm}
      #ticket .k2{font-size:13pt}
      #ticket .esp{height:4mm}
      #ticket .sec{background:#000;color:#fff;text-align:center;font-weight:800;font-size:14pt;margin:3mm 0 2mm;padding:1mm 0}
      #ticket .quita{display:inline-block;background:#000;color:#fff;font-weight:800;font-size:13pt;margin:0.5mm 0 0.5mm 5mm;padding:0 2mm}
      #ticket .extra{padding-left:5mm;font-weight:800}
      #ticket .peq{font-size:8pt;word-break:break-all}
      #ticket .corte{break-after:page;page-break-after:always;height:0}
      #ticket .puesto{font-size:20pt;font-weight:800;text-align:center;border:2px solid #000;margin:0 0 2mm}
    }`;
  document.head.appendChild(css);
  function caja() {
    let el = document.getElementById('ticket');
    if (!el) { el = document.createElement('div'); el.id = 'ticket'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    return el;
  }
  /* ── Qué impresora usa esta tablet ── */
  const PREF = 'op-impresora';
  const lee = (k, def) => { try { return localStorage.getItem(k) || def; } catch (e) { return def; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const modo = () => lee(PREF, 'navegador');
  const papel = () => lee('op-imp-papel', '80');            // 80 mm (48 letras) o 58 mm (32 letras)
  const conCajon = () => lee('op-imp-cajon', '0') === '1';  // cajón portamonedas enchufado a la impresora
  const sinTildes = () => lee('op-imp-sintildes', '0') === '1';
  const ipEpson = () => lee('op-imp-ip', '').trim();
  const pintaCSS = () => { css.textContent = cssTicket(); };
  pintaCSS();
  const esAndroid = /Android/i.test(navigator.userAgent);
  // opciones.cajon: abrir el cajón con este ticket (cobro en efectivo), si está activado en esta tablet.
  function imprimir(html, opciones = {}) {
    caja().innerHTML = html;
    if (modo() === 'epson') return enviaEpson(escpos(caja(), !!opciones.cajon && conCajon()));
    if (modo() === 'rawbt') {
      if (esAndroid) return rawbt(caja(), !!opciones.cajon && conCajon());
      if (!imprimir.avisado) { imprimir.avisado = true; alert('RawBT sólo funciona en tablets Android. En este equipo se imprime con el navegador.'); }
    }
    window.print();
  }

  /* ── Ticket → ESC/POS para RawBT (80 mm: 48 caracteres por línea · 58 mm: 32) ── */
  let COLS = 48;
  const PATADA = [0x1B, 0x70, 0x00, 0x19, 0xFA];   // abrir cajón (pin 2)
  function abrirCajon(silencioso) {
    if (modo() === 'epson' && conCajon()) return enviaEpson([0x1B, 0x40, ...PATADA], silencioso);
    if (!(modo() === 'rawbt' && esAndroid && conCajon())) {
      if (!silencioso) alert('El cajón se abre a través de la impresora: elige "Epson por red" o RawBT y activa "Tengo cajón".');
      return;
    }
    enviaRawbt([0x1B, 0x40, ...PATADA]);
  }
  // Página de códigos PC858 (la de casi todas las térmicas ESC/POS): español y €.
  const CP = { 'á': 0xA0, 'é': 0x82, 'í': 0xA1, 'ó': 0xA2, 'ú': 0xA3, 'ñ': 0xA4, 'Ñ': 0xA5, 'ü': 0x81, 'Ü': 0x9A, '¿': 0xA8, '¡': 0xAD,
    '€': 0xD5, 'Á': 0xB5, 'É': 0x90, 'Í': 0xD6, 'Ó': 0xE0, 'Ú': 0xE9, 'º': 0xA7, 'ª': 0xA6, 'ç': 0x87, 'Ç': 0x80, '·': 0xFA, '×': 0x9E,
    'à': 0x85, 'è': 0x8A, 'ò': 0x95, '°': 0xF8 };
  const SUST = { '−': '-', '–': '-', '—': '-', '“': '"', '”': '"', '‘': "'", '’': "'", '…': '...', '\u00a0': ' ', '✓': 'OK', '!!': '!!' };
  // Si la impresora saca símbolos raros en las tildes o el €: se quitan (antes de medir las líneas).
  const limpia = txt => !sinTildes() ? txt : String(txt).replace(/€/g, 'EUR').replace(/×/g, 'x').replace(/[ñÑ]/g, m => m === 'ñ' ? '\u0001' : '\u0002').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'n').replace(/\u0002/g, 'N').replace(/[¿¡]/g, '').replace(/·/g, '-').replace(/[ºª°]/g, '.');
  function bytesDe(txt) {
    const out = [];
    for (const ch of String(txt)) {
      const c = SUST[ch] ?? ch;
      for (const k of c) {
        const code = k.codePointAt(0);
        if (code === 10) out.push(10);
        else if (code >= 32 && code < 127) out.push(code);
        else if (CP[k] != null) out.push(CP[k]);
        else if (code > 0xFFFF || (code >= 0x2600 && code <= 0x27BF)) { /* emojis fuera */ }
        else out.push(63);
      }
    }
    return out;
  }
  const largo = t => [...String(t)].length;
  function partir(txt, ancho) {
    const lineas = []; let actual = '';
    String(txt).split(/\s+/).filter(Boolean).forEach(p => {
      while (largo(p) > ancho) { if (actual) { lineas.push(actual); actual = ''; } lineas.push(p.slice(0, ancho)); p = p.slice(ancho); }
      if (!actual) actual = p; else if (largo(actual) + 1 + largo(p) <= ancho) actual += ' ' + p; else { lineas.push(actual); actual = p; }
    });
    if (actual) lineas.push(actual);
    return lineas.length ? lineas : [''];
  }
  function texto(el) {
    const c = el.cloneNode(true); c.querySelectorAll('br').forEach(b => b.replaceWith('\n')); c.querySelectorAll('svg').forEach(x => x.remove());
    return limpia(c.textContent).split('\n').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  }
  function escpos(raiz, cajon) {
    COLS = papel() === '58' ? 32 : 48;
    const B = [0x1B, 0x40, 0x1B, 0x74, 19];          // iniciar · página PC858
    if (cajon) B.push(...PATADA);
    const ESC = (...x) => B.push(...x);
    const estilo = (alinear, tam, negrita) => { ESC(0x1B, 0x61, alinear); ESC(0x1D, 0x21, tam); ESC(0x1B, 0x45, negrita ? 1 : 0); };
    const linea = t => { B.push(...bytesDe(t), 10); };
    for (const el of raiz.children) {
      const cl = el.classList;
      if (el.tagName === 'HR') { estilo(0, 0, false); linea('-'.repeat(COLS)); continue; }
      if (cl.contains('corte')) { estilo(0, 0, false); B.push(10, 10, 10, 10); ESC(0x1D, 0x56, 0x42, 0); continue; }   // cortar y seguir
      if (el.dataset && el.dataset.qr) {          // QR (valorar el ticket)
        estilo(1, 0, false); const d = bytesDe(el.dataset.qr); const n = d.length + 3;
        ESC(0x1D, 0x28, 0x6B, 4, 0, 0x31, 0x41, 0x32, 0); ESC(0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x43, Math.min(12, +el.dataset.qrt || 6)); ESC(0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x45, 0x30);
        ESC(0x1D, 0x28, 0x6B, n & 255, n >> 8, 0x31, 0x50, 0x30, ...d); ESC(0x1D, 0x28, 0x6B, 3, 0, 0x31, 0x51, 0x30); B.push(10);
        continue;
      }
      if (cl.contains('esp')) { estilo(0, 0, false); B.push(10); continue; }   // línea en blanco
      if (cl.contains('sec')) {                    // franja negra de título de bloque (doble alto, a todo lo ancho)
        estilo(0, 0x01, true); const t = ' ' + texto(el) + ' '; const pad = Math.max(0, COLS - largo(t)); const iz = Math.floor(pad / 2);
        B.push(10); B.push(0x1D, 0x42, 1); linea(' '.repeat(iz) + t + ' '.repeat(pad - iz)); B.push(0x1D, 0x42, 0); B.push(10); continue;
      }
      if (cl.contains('quita')) {                  // SIN … / notas: blanco sobre negro, doble alto
        estilo(0, 0x01, true); partir(texto(el), COLS - 6).forEach(x => { B.push(32, 32, 32); B.push(0x1D, 0x42, 1); linea(' ' + x + ' '); B.push(0x1D, 0x42, 0); }); continue;
      }
      const grande = cl.contains('num') ? 0x33 : cl.contains('g') || cl.contains('puesto') || cl.contains('k') ? 0x11 : cl.contains('tot') || cl.contains('k2') ? 0x01 : 0;
      const ancho = cl.contains('num') ? Math.floor(COLS / 4) : cl.contains('g') || cl.contains('puesto') || cl.contains('k') ? COLS / 2 : COLS;
      if (cl.contains('puesto')) { estilo(1, grande, true); B.push(0x1D, 0x42, 1); linea(' ' + texto(el) + ' '); B.push(0x1D, 0x42, 0); continue; }   // en negativo
      const negrita = cl.contains('g') || cl.contains('k') || cl.contains('extra') || cl.contains('tot') || cl.contains('num') || cl.contains('nota') || !!el.querySelector(':scope > b:only-child');
      if (cl.contains('l') && el.children.length >= 2) {   // izquierda ……… derecha
        estilo(0, grande, negrita);
        const izq = texto(el.children[0]), der = texto(el.children[el.children.length - 1]);
        const ls = partir(izq, Math.max(10, ancho - largo(der) - 1));
        ls.forEach((t, i) => linea(i === ls.length - 1 ? t + ' '.repeat(Math.max(1, ancho - largo(t) - largo(der))) + der : t));
        continue;
      }
      const t = texto(el); if (!t) continue;
      estilo(cl.contains('c') ? 1 : 0, grande, negrita);
      const sangria = cl.contains('op') || cl.contains('nota') ? '   ' : '';
      t.split('\n').forEach(par => partir(par, ancho - sangria.length).forEach(x => linea(sangria + x)));
    }
    estilo(0, 0, false); B.push(10, 10, 10, 10); ESC(0x1D, 0x56, 0x42, 0);   // avanzar y cortar
    return new Uint8Array(B);
  }
  function rawbt(raiz, cajon) { enviaRawbt(escpos(raiz, cajon)); }
  /* ── Epson por red (ePOS-Print): el ESC/POS en hexadecimal dentro de <command>.
     Se envían de uno en uno (cola) para que dos tickets seguidos no se mezclen.
     Si uno no sale, se guarda para "Reintentar" y el aviso lleva a la ayuda paso a paso. ── */
  let colaEpson = Promise.resolve();
  let fallido = null;   // último ticket que no salió (bytes), para reintentar
  const EST = { EX_TIMEOUT: 'no contesta a tiempo', EPTR_COVER_OPEN: 'la tapa está abierta', EPTR_REC_EMPTY: 'no le queda papel', EX_ENPC_TIMEOUT: 'está ocupada',
    DeviceNotFound: 'no encuentra la impresora', EPTR_AUTOMATICAL: 'error de la impresora (revisa papel y cuchilla)', EPTR_UNRECOVERABLE: 'error grave: apágala y enciéndela',
    EPTR_CUTTER: 'se ha atascado la cuchilla: abre la tapa, quita el papel enganchado y ciérrala', EPTR_MECHANICAL: 'error de la impresora: abre y cierra la tapa' };
  // Qué paso de la ayuda arregla cada fallo.
  const PASO_DE = { EPTR_COVER_OPEN: 1, EPTR_REC_EMPTY: 1, EPTR_AUTOMATICAL: 1, EPTR_UNRECOVERABLE: 1, EPTR_CUTTER: 1, EPTR_MECHANICAL: 1 };
  function marcaBoton(mal) {
    ['b-impresora', 'p-impresora'].forEach(id => { const b = document.getElementById(id); if (b) { b.classList.toggle('imp-mal', !!mal); if (mal) b.title = 'La impresora no está imprimiendo: pulsa para arreglarlo'; } });
  }
  function avisoImp(txt, malo) {
    let t = document.getElementById('imp-aviso');
    if (!t) { t = document.createElement('div'); t.id = 'imp-aviso'; t.setAttribute('role', 'status');
      t.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;max-width:min(560px,92vw);padding:12px 16px;border-radius:12px;font:600 15px/1.35 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)';
      document.body.appendChild(t); }
    t.style.background = malo ? '#7C2430' : '#1f5130'; t.style.color = '#fff'; t.hidden = false;
    const bt = 'font:700 15px system-ui,sans-serif;padding:9px 14px;border-radius:9px;border:0;cursor:pointer';
    t.innerHTML = malo
      ? `<div>${txt}</div><div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          ${fallido ? `<button type="button" data-imp="reintentar" style="${bt};background:#fff;color:#7C2430">Reintentar</button>` : ''}
          <button type="button" data-imp="ayuda" style="${bt};background:#f3d9a4;color:#3a1d0f">Cómo arreglarlo</button>
          <button type="button" data-imp="cerrar" style="${bt};background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5)">Cerrar</button></div>`
      : txt;
    t.onclick = e => {
      const a = e.target.closest('[data-imp]'); if (!a) return;
      t.hidden = true;
      if (a.dataset.imp === 'reintentar' && fallido) { const b = fallido; fallido = null; enviaEpson(b); }
      if (a.dataset.imp === 'ayuda') {   // por el botón de la pantalla, para que salgan también sus opciones (comandas, QR)
        const bi = document.getElementById('b-impresora') || document.getElementById('p-impresora');
        if (bi) { bi.click(); const ay = document.getElementById('imp-ayuda'); if (ay) ay.open = true; } else ajustesImpresora({ ayuda: true });
      }
    };
    clearTimeout(avisoImp.t);
    if (!malo) avisoImp.t = setTimeout(() => { t.hidden = true; }, 2500);   // los fallos se quedan hasta que alguien los cierra
  }
  // Habla con la Epson. b = bytes ESC/POS (vacío = sólo pregunta cómo está, no imprime nada).
  // Devuelve { ok, code, motivo, paso }; paso = número del paso de la ayuda que lo arregla.
  async function hablaEpson(b) {
    const ip = ipEpson();
    if (!ip) return { ok: false, motivo: 'falta escribir la IP de la impresora', paso: 3 };
    const hex = Array.from(b || [], x => x.toString(16).padStart(2, '0')).join('');
    const xml = '<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>' +
      '<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">' + (hex ? '<command>' + hex + '</command>' : '') + '</epos-print></s:Body></s:Envelope>';
    const url = `https://${ip}/cgi-bin/epos/service.cgi?devid=local_printer&timeout=10000`;
    const ctl = window.AbortController ? new AbortController() : null;
    const reloj = setTimeout(() => ctl && ctl.abort(), 12000);
    const t0 = Date.now();
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' }, body: xml, signal: ctl ? ctl.signal : undefined });
      const txt = await r.text();
      const ok = /success="true"/.test(txt); const code = (txt.match(/code="([^"]*)"/) || [])[1] || '';
      if (ok) { guarda('op-imp-ok', new Date().toISOString()); marcaBoton(false); return { ok: true }; }
      return { ok: false, code, motivo: EST[code] || code || 'error desconocido', paso: PASO_DE[code] || 1 };
    } catch (e) {
      // Falla al instante: casi siempre es que esta tablet no ha aceptado el certificado o no tiene permiso de red local.
      // Tarda y no contesta: apagada, IP equivocada o la tablet está en otra wifi.
      return Date.now() - t0 < 2500
        ? { ok: false, motivo: 'esta tablet aún no tiene permiso para hablar con la impresora (o la IP no es la suya)', paso: 4 }
        : { ok: false, motivo: 'no contesta: está apagada, la IP no es la buena o la tablet está en otra wifi', paso: 2 };
    } finally { clearTimeout(reloj); }
  }
  function enviaEpson(b, silencioso) {
    if (!ipEpson()) { fallido = b; marcaBoton(true); avisoImp('No sé dónde está la impresora: falta su IP.', true); return Promise.resolve(false); }
    const vez = colaEpson.then(async () => {
      const r = await hablaEpson(b);
      if (!r.ok) {
        fallido = b; marcaBoton(true);
        if (!silencioso) avisoImp(`🖨 El ticket NO ha salido: ${esc(r.motivo)}.`, true);
      }
      return r.ok;
    });
    colaEpson = vez.catch(() => false);
    return vez;
  }
  function enviaRawbt(b) {
    let bin = ''; b.forEach(x => { bin += String.fromCharCode(x); });
    location.href = 'intent:base64,' + btoa(bin) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
  }

  /* ── Botón 🖨: estado de la impresora, "Comprobar", ayuda paso a paso y ajustes ── */
  let opcionesImp = {};
  const S = 'display:flex;gap:10px;align-items:flex-start';
  const PASOS = [
    ['Mírala', 'Encendida, con la luz <b>verde fija</b>, la tapa bien cerrada y con papel. Si hay una luz <b>roja</b> o parpadea: falta papel o la tapa está mal cerrada. Ábrela, coloca el rollo y ciérrala apretando hasta que haga clic.'],
    ['Cable y wifi', 'El <b>cable de red</b> bien metido en la impresora (por detrás) y en el router: la lucecita del conector tiene que estar encendida. Esta tablet tiene que estar en la <b>wifi del local</b> (no en datos móviles ni en otra wifi).'],
    ['La IP de la impresora', 'Apágala. Mantén pulsado el botón <b>FEED</b> y enciéndela; suelta cuando empiece a imprimir. En el papel busca <b>IP Address</b> (algo como 192.168.1.133) y escríbela aquí: <input id="imp-ip" inputmode="decimal" placeholder="192.168.1.133" autocomplete="off" style="display:block;margin-top:6px;width:100%;max-width:240px;font:600 17px system-ui;padding:9px 11px;border:2px solid #d9cbbd;border-radius:9px">'],
    ['Dar permiso a esta tablet', 'Pulsa <button class="b" type="button" id="imp-abrir" style="margin:4px 0">Abrir la impresora</button>. Sale un aviso de seguridad: es normal. Pulsa <b>Avanzado</b> (en iPad: <b>Mostrar detalles</b>) y luego <b>Acceder</b> o <b>Visitar sitio web</b>. Cuando veas la página de Epson, cierra esa pestaña y vuelve aquí. Hay que hacerlo <b>una vez en cada tablet</b> y otra vez si cambia la IP.'],
    ['Permitir la red local', 'Si el navegador pregunta si esta página puede <b>buscar o conectarse a dispositivos de la red local</b>, pulsa <b>Permitir</b>. Si ya dijiste que no: toca el candado junto a la dirección → Permisos → Red local → Permitir.'],
    ['Comprobar', 'Pulsa <b>Comprobar</b> arriba. Si sigue en rojo: apaga y enciende la impresora, espera 1 minuto y vuelve a comprobar. Si aun así no va, avisa al encargado con lo que pone en rojo.'],
  ];
  function ajustesImpresora(opciones = {}) {
    opcionesImp = opciones;
    let d = document.getElementById('dlg-impresora');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'dlg-impresora'; d.className = 'dlg';
      d.innerHTML = `<form method="dialog" style="display:flex;flex-direction:column;gap:12px;min-width:min(460px,88vw);max-width:560px">
        <h2 style="margin:0">Impresora de esta tablet</h2>
        <div id="imp-estado" style="border-radius:12px;padding:12px 14px;font:600 16px/1.35 system-ui,sans-serif"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="b b-ok" type="button" id="imp-comprobar" style="font-size:16px;padding:12px 18px">Comprobar</button>
          <button class="b" type="button" id="imp-prueba" style="font-size:16px;padding:12px 18px">Imprimir prueba</button>
          ${opciones.local ? '<button class="b" type="button" id="imp-qr-pedir" title="Imprime un QR que lleva a la carta para pedir desde el móvil">QR para pedir</button>' : ''}
        </div>
        <details id="imp-ayuda" style="background:#f6f1eb;border-radius:12px;padding:10px 14px"><summary style="cursor:pointer;font:800 16px system-ui,sans-serif">¿No imprime? Sigue estos pasos</summary>
          <ol id="imp-pasos" style="margin:10px 0 4px;padding-left:0;list-style:none;display:flex;flex-direction:column;gap:10px;font-size:14.5px;line-height:1.45">
            ${PASOS.map(([t, x], i) => `<li data-paso="${i + 1}" style="display:flex;gap:10px;border-radius:10px;padding:8px"><b style="flex:none;width:28px;height:28px;border-radius:50%;background:#7C2430;color:#fff;display:grid;place-items:center">${i + 1}</b><div><b>${t}.</b> ${x}</div></li>`).join('')}
          </ol></details>
        <details id="imp-otros" style="border-top:1px solid #e3d8cc;padding-top:10px"><summary style="cursor:pointer;font-weight:700">Ajustes de la impresora</summary>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
          <b style="font-size:14px">Tipo de impresora</b>
          <label style="${S}"><input type="radio" name="imp" value="epson"> <span><b>Epson por red · la de los locales</b><br><small>Directo a la Epson (TM-m30III) por cable de red, sin diálogo.</small></span></label>
          <label style="${S}"><input type="radio" name="imp" value="rawbt"> <span><b>RawBT (Android)</b><br><small>Con la app RawBT: Bluetooth, USB o red.</small></span></label>
          <label style="${S}"><input type="radio" name="imp" value="navegador"> <span><b>Navegador</b><br><small>Sale el diálogo de imprimir del navegador.</small></span></label>
          <details id="imp-rawbt" style="background:#f6f1eb;border-radius:10px;padding:8px 12px"><summary style="cursor:pointer;font-weight:700">Cómo dejar RawBT funcionando</summary>
            <ol style="margin:8px 0 4px;padding-left:20px;font-size:13.5px;line-height:1.45">
              <li>Conecta la impresora: <b>Bluetooth</b> (emparéjala en Ajustes → Bluetooth; PIN 0000 o 1234), <b>USB</b> (cable OTG) o <b>red</b>.</li>
              <li>Instala <b>RawBT</b> desde Google Play. En sus Ajustes: Conexión = la tuya, Driver = ESC/POS, Papel = 80 o 58 mm.</li>
              <li>Pulsa <b>Imprimir prueba</b>; la primera vez elige RawBT y <b>"Siempre"</b>.</li>
            </ol></details>
          <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center"><b style="font-size:14px">Papel:</b>
            <label style="display:flex;gap:6px"><input type="radio" name="imp-papel" value="80"> 80 mm</label>
            <label style="display:flex;gap:6px"><input type="radio" name="imp-papel" value="58"> 58 mm</label></div>
          <label style="${S}"><input type="checkbox" id="imp-cajon"> <span><b>Tengo cajón portamonedas</b> enchufado a la impresora<br><small>Se abre solo al cobrar en efectivo.</small></span></label>
          <label style="${S}"><input type="checkbox" id="imp-sintildes"> <span>Quitar tildes y € <small>(sólo si salen símbolos raros)</small></span></label>
          <div id="imp-comandas" hidden style="border-top:1px solid #e3d8cc;padding-top:10px;display:flex;flex-direction:column;gap:8px">
            <b>Comandas en papel (sin pantalla en cocina)</b>
            <label style="display:flex;gap:10px"><input type="radio" name="impc" value="no"> <span>No imprimir: hay pantalla de Comandas en cocina</span></label>
            <label style="display:flex;gap:10px"><input type="radio" name="impc" value="junta"> <span>Imprimir una comanda con todo al enviar</span></label>
            <label style="display:flex;gap:10px"><input type="radio" name="impc" value="separada"> <span>Imprimir separada: un ticket para <b>cocina</b> y otro para <b>barra</b></span></label>
            <small>Lo que va a cocina o a barra se decide en admin → Carta. Los pedidos de la web y del QR se imprimen con el botón "Por imprimir".</small>
          </div>
          <button class="b" type="button" id="imp-cajon-prueba" style="align-self:flex-start">Probar cajón</button>
          </div></details>
        <div class="dlg-pie" style="display:flex;gap:8px;justify-content:flex-end"><button class="b b-ok" value="ok">Listo</button></div>
      </form>`;
      document.body.appendChild(d);
      d.addEventListener('change', e => {
        if (e.target.name === 'imp') { guarda(PREF, e.target.value); pinta(); }
        if (e.target.name === 'imp-papel') { guarda('op-imp-papel', e.target.value); pintaCSS(); }
        if (e.target.id === 'imp-cajon') guarda('op-imp-cajon', e.target.checked ? '1' : '0');
        if (e.target.id === 'imp-sintildes') guarda('op-imp-sintildes', e.target.checked ? '1' : '0');
        if (e.target.name === 'impc') { guarda('op-imprimir-comanda', e.target.value); if (typeof opcionesImp.alCambiar === 'function') opcionesImp.alCambiar(); }
      });
      // La IP se guarda al escribirla (quitando espacios y "https://" si alguien la pega así).
      d.querySelector('#imp-ip').addEventListener('input', e => {
        guarda('op-imp-ip', e.target.value.replace(/^\s*https?:\/\//i, '').replace(/[\/\s].*$/, '').trim()); estado(null); });
      d.querySelector('#imp-abrir').onclick = () => {
        if (!ipEpson()) { estado({ ok: false, motivo: 'primero escribe la IP de la impresora (paso 3)', paso: 3 }); return; }
        window.open(`https://${ipEpson()}/`, '_blank', 'noopener');
      };
      d.querySelector('#imp-comprobar').onclick = comprobar;
      d.querySelector('#imp-cajon-prueba').onclick = () => abrirCajon(false);
      const bq = d.querySelector('#imp-qr-pedir'); if (bq) bq.onclick = () => qrPedir(typeof opcionesImp.local === 'function' ? opcionesImp.local() : opcionesImp.local);
      d.querySelector('#imp-prueba').onclick = async () => {
        const r = await imprimir(`<div class="c g">ÓRALE PADRE</div><div class="c">Prueba de impresora</div><hr>
          <div class="l"><span><b>2×</b> Burrito de cochinita</span><span>19,80 €</span></div><div class="op">+ Guacamole</div><div class="nota">!! Sin cebolla</div>
          <hr><div class="l tot"><span>TOTAL</span><span>19,80 €</span></div><div class="c">Áéíóú ñ ¿¡ € · ${new Date().toLocaleString('es-ES')}</div>
          <div class="c peq">Papel ${papel()} mm · ${'1234567890'.repeat(5).slice(0, papel() === '58' ? 32 : 48)}</div>`);
        if (modo() === 'epson') { document.getElementById('imp-aviso') && (document.getElementById('imp-aviso').hidden = true); estado(r ? { ok: true, prueba: true } : await hablaEpson()); }
      };
      // Al volver de aceptar el certificado en otra pestaña, se comprueba sola.
      document.addEventListener('visibilitychange', () => { if (!document.hidden && d.open && modo() === 'epson' && ipEpson()) comprobar(); });
    }
    function estado(r) {
      const e = d.querySelector('#imp-estado');
      const okAt = lee('op-imp-ok', '');
      const ultima = okAt ? 'Imprimió bien por última vez: ' + new Date(okAt).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '.' : '';
      let fondo = '#efe7dd', color = '#3a1d0f', txt;
      if (modo() !== 'epson') txt = modo() === 'rawbt' ? (esAndroid ? 'Imprime con la app RawBT. Pulsa "Imprimir prueba".' : 'Ojo: RawBT sólo funciona en tablets Android. Elige "Epson por red" en Ajustes.')
        : 'Esta tablet imprime con el diálogo del navegador. Si tenéis la Epson por red, elige "Epson por red" en Ajustes (abajo).';
      else if (!r) txt = (ipEpson() ? `Epson en <b>${esc(ipEpson())}</b>. Pulsa <b>Comprobar</b>.` : 'Falta la IP de la impresora: mira el <b>paso 3</b>.') + (ultima ? `<br><small style="font-weight:500">${ultima}</small>` : '');
      else if (r.cargando) txt = 'Comprobando la impresora… (puede tardar unos segundos)';
      else if (r.ok) { fondo = '#1f5130'; color = '#fff'; txt = r.prueba ? '✓ Ha salido la prueba. La impresora funciona.' : `✓ Conectada (${esc(ipEpson())}). Todo bien: ya puedes imprimir.`; fallido && (txt += '<br><small>Había un ticket sin salir: pulsa Reintentar en el aviso.</small>'); }
      else { fondo = '#7C2430'; color = '#fff'; txt = `✗ No imprime: ${esc(r.motivo)}.` + (r.paso ? ` <b>Mira el paso ${r.paso}</b> ↓` : ''); }
      e.style.background = fondo; e.style.color = color; e.innerHTML = txt;
      d.querySelectorAll('#imp-pasos [data-paso]').forEach(li => { const marca = r && !r.ok && +li.dataset.paso === r.paso; li.style.background = marca ? '#fff3c4' : ''; li.style.outline = marca ? '2px solid #d9a400' : ''; });
      if (r && !r.ok && r.paso) { d.querySelector('#imp-ayuda').open = true; const li = d.querySelector(`#imp-pasos [data-paso="${r.paso}"]`); li && li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      if (r && r.ok && fallido) { const b = fallido; fallido = null; enviaEpson(b); }   // si había uno sin salir, sale ahora
    }
    async function comprobar() {
      if (modo() !== 'epson') { estado(null); return; }
      estado({ cargando: true });
      estado(await hablaEpson());   // pregunta sin imprimir nada
    }
    function pinta() {
      const ep = modo() === 'epson';
      d.querySelector('#imp-comprobar').hidden = !ep;
      d.querySelector('#imp-ayuda').hidden = !ep;
      d.querySelector('#imp-rawbt').hidden = modo() !== 'rawbt';
      estado(null);
    }
    d.querySelector('#imp-ip').value = ipEpson();
    d.querySelectorAll('[name=imp]').forEach(r => { r.checked = r.value === modo(); });
    d.querySelectorAll('[name=imp-papel]').forEach(r => { r.checked = r.value === papel(); });
    d.querySelector('#imp-cajon').checked = conCajon(); d.querySelector('#imp-sintildes').checked = sinTildes();
    d.querySelector('#imp-comandas').hidden = !opciones.comandas;
    d.querySelectorAll('[name=impc]').forEach(r => { r.checked = r.value === prefComanda(); });
    d.querySelector('#imp-otros').open = modo() !== 'epson' && !lee(PREF, '');
    pinta();
    d.querySelector('#imp-ayuda').open = !!opciones.ayuda || !ipEpson();
    if (!d.open) d.showModal();
    if (modo() === 'epson') { if (ipEpson()) comprobar(); else estado({ ok: false, motivo: 'falta escribir la IP de la impresora', paso: 3 }); }   // al abrir, se comprueba sola
  }

  const lineasHTML = (lineas, precios = true) => lineas.map(l => `
    <div class="l"><span><b>${l.cantidad}×</b> ${esc(l.nombre)}</span>${precios ? `<span>${euros(l.unitario * l.cantidad)}</span>` : ''}</div>
    ${precios && l.dto ? `<div class="op">${l.dto === 100 ? 'Invitado' : 'Dto. ' + l.dto + ' %'} (antes ${euros(l.unitario_original * l.cantidad)})</div>` : ''}
    ${(l.opciones || []).map(o => `<div class="op">+ ${esc(o.nombre)}</div>`).join('')}
    ${l.nota ? `<div class="nota">!! ${esc(l.nota)}</div>` : ''}`).join('');

  // Platos de la comanda: letra doble, opciones y notas a doble alto y un hueco entre platos (más fácil de leer en cocina).
  // Con la carta: agrupadas por tipo (ENTRANTES, TACOS, BURRITOS… BEBIDAS) con una franja negra de título.
  // Opciones: "SIN …" en negativo (blanco sobre negro), "+ EXTRA …" en negrita grande; "Sin extras" no sale.
  // tag: marca del puesto que prepara esa opción cuando no es el mismo que el del plato (p. ej. la salsa extra de un burrito la pone cocina).
  const opcionCocina = (o, tag) => {
    const c = window.OP.claseOpcion ? window.OP.claseOpcion(o.nombre) : 'op';
    const m = tag ? ' [' + tag + ']' : '';
    if (c === 'nada') return '';
    if (c === 'sin') return `<div class="quita">SIN ${esc(String(o.nombre).replace(/^(sin|no|quitar)\s*:?\s*/i, '').toUpperCase())}${m}</div>`;
    if (c === 'extra') return `<div class="extra k2">+ EXTRA ${esc(String(o.nombre).replace(/^(con\s+)?extra\s*:?\s*/i, '').toUpperCase())}${m}</div>`;
    return `<div class="op k2">+ ${esc(o.nombre)}${m}</div>`;
  };
  // «lleva»: lo que trae siempre un producto (p. ej. Trio Lalala = Baby Cochinita + Chancho + Don Pastor), sale bajo el nombre.
  const llevaDe = (carta, id) => { const p = carta && (carta.productos || []).find(x => x.id === id); return p && p.lleva ? String(p.lleva) : ''; };
  // marca(l) → {plato:'COC'|'BAR', opcion:o=>'COC'|'BAR'|''}: con pedidos de cocina y barra, cada plato lleva a la derecha quién lo hace.
  const lineaCocina = (l, carta, marca) => { const mk = marca ? marca(l) : null; return `
    ${mk ? `<div class="l k"><span>${l.cantidad}x ${esc(l.nombre)}</span><span>[${mk.plato}]</span></div>` : `<div class="k">${l.cantidad}x ${esc(l.nombre)}</div>`}
    ${!/^Para /.test(l.nombre || '') && llevaDe(carta, l.producto) ? `<div class="extra">LLEVA: ${esc(llevaDe(carta, l.producto))}</div>` : ''}
    ${(l.opciones || []).map(o => opcionCocina(o, mk ? mk.opcion(o) : '')).join('')}
    ${l.nota ? `<div class="quita">!! ${esc(l.nota)}</div>` : ''}
    <div class="esp"></div>`; };
  function lineasCocina(lineas, carta, marca) {
    const OP = window.OP;
    if (!carta || !OP.tipoDe) return lineas.map(l => lineaCocina(l, carta, marca)).join('');
    const grupos = new Map();
    lineas.forEach(l => { const t = OP.tipoDe(carta, l.producto, l.nombre); if (!grupos.has(t)) grupos.set(t, []); grupos.get(t).push(l); });
    return [...grupos.entries()].sort((a, b) => OP.ordenTipo(a[0]) - OP.ordenTipo(b[0]))
      .map(([t, ls]) => `<div class="sec">${t.nom}</div>` + ls.map(l => lineaCocina(l, carta, marca)).join('')).join('');
  }

  // Para llevar: cuenta marcada así en el TPV, pedido de la web, o cuenta llamada "Llevar …".
  const esLlevarP = p => !!p.llevar || p.canal !== 'sala' || /^(llevar|uber|glovo)\b/i.test(p.mesa || p.cliente_nombre || '');
  /** Comanda para cocina: sin precios, letra grande. */
  // Lo que prepara el otro puesto, en pequeño: para que cada ticket tenga el pedido completo.
  function restoComanda(ls, otro) {
    if (!ls || !ls.length) return '';
    return `<hr><div class="c"><b>RESTO DEL PEDIDO · LO HACE ${esc(otro)}</b></div>` + ls.map(l => {
      const ops = (l.opciones || []).filter(o => !window.OP.claseOpcion || window.OP.claseOpcion(o.nombre) !== 'nada').map(o => o.nombre);
      return `<div class="op">${l.cantidad}x ${esc(l.nombre)}${ops.length ? ' (' + esc(ops.join(', ')) + ')' : ''}${l.nota ? ' !! ' + esc(l.nota) : ''}</div>`;
    }).join('');
  }
  function comanda(p, local, carta, resto, marca) {
    return `
      <div class="c"><b>ÓRALE PADRE · ${esc((local || '').replace(/^Órale Padre\s*/, '').toUpperCase())}</b></div>
      ${(() => { const pl = window.OP.plataformaDe && window.OP.plataformaDe(p.mesa || p.cliente_nombre); return pl ? `<div class="puesto">${pl === 'uber' ? 'UBER EATS' : 'GLOVO'}</div>` : esLlevarP(p) ? '<div class="puesto">PARA LLEVAR</div>' : ''; })()}
      <div class="c g">${p.canal === 'sala' ? esc(p.mesa || 'SALA') : 'PEDIDO WEB'}</div>
      <div class="c num">#${p.numero}</div>
      ${p.canal !== 'sala' ? `<div class="c"><b>${esc(p.cliente_nombre)}</b> · ${esc(p.cliente_tel || '')}</div>` : ''}
      <div class="c">${p.canal === 'sala' ? 'Marchada' : 'Recogida'}: <b>${fecha(p.canal === 'sala' ? p.creado : p.recogida).slice(-5)}</b></div>
      <hr>${lineasCocina(p.lineas, carta, marca)}${resto || ''}
      ${p.notas ? `<hr><div class="nota k2">NOTA: ${esc(p.notas)}</div>` : ''}
      <hr><div class="c peq">Comanda interna · no es factura</div>`;
  }

  /** Comanda de un pedido para cocina y barra.
      modo 'junta' = una sola comanda; 'separada' = si el pedido tiene de los dos puestos, el MISMO ticket completo
      (una copia por puesto, con corte) y cada plato marcado a la derecha [COC] o [BAR]. copias: cuántas (por defecto 2). */
  function comandasPorPuesto(p, local, carta, modo, copias) {
    const OP = window.OP;
    if (modo !== 'separada' || !carta || !OP.puestoDe) return comanda(p, local, carta);
    const tag = k => k === 'barra' ? 'BAR' : 'COC';
    const deBarra = new Set((carta.productos || []).filter(x => OP.puestoDe(carta, x.id) === 'barra').map(x => x.nombre.toLowerCase()));
    const puestos = new Set(p.lineas.map(l => OP.puestoDe(carta, l.producto)));
    // Opciones que hace el otro puesto: salsas/extras de lo de barra las pone cocina; el burrito/bebida elegidos en un combo, barra.
    const marca = l => { const k = OP.puestoDe(carta, l.producto);
      return { plato: tag(k), opcion: o => {
        const n = String(o.nombre || '');
        if (k === 'barra' && /^extra|salsa/i.test(n) && !/^sin /i.test(n)) { puestos.add('cocina'); return 'COC'; }
        if (k !== 'barra' && deBarra.has(n.replace(/^\d+\s*[×x]?\s*/, '').toLowerCase())) { puestos.add('barra'); return 'BAR'; }
        return ''; } }; };
    const html = comanda(p, local, carta, '', marca);   // calcula también si intervienen los dos puestos
    if (puestos.size < 2) return comanda(p, local, carta);
    const una = html + '<div class="c peq">[COC] = cocina · [BAR] = barra</div>';
    return Array.from({ length: copias || 2 }, () => una).join('<div class="corte"></div>');
  }

  /** Pre-cuenta: lo que se lleva a la mesa antes de cobrar. */
  function precuenta(nombre, lineas, total) {
    return `
      <div class="c g">ÓRALE PADRE</div>
      <div class="c">${esc(nombre)} · ${fecha(new Date())}</div>
      <hr>${lineasHTML(lineas)}
      <hr><div class="l tot"><span>TOTAL</span><span>${euros(total)}</span></div>
      <div class="c peq">IVA incluido · Pre-cuenta, no es factura</div>`;
  }

  /** Factura simplificada. */
  function factura(t) {
    const e = t.emisor || {};
    return `
      <div class="c g">ÓRALE PADRE</div>
      <div class="c">${esc(e.razon_social)} · NIF ${esc(e.cif)}</div>
      <div class="c peq">${esc(e.direccion)}</div>
      ${e.local ? `<div class="c peq">${esc(e.local)}${e.direccion_local ? ' · ' + esc(e.direccion_local) : ''}</div>` : ''}
      <hr>
      <div class="c"><b>FACTURA SIMPLIFICADA ${esc(t.serie)}-${String(t.numero).padStart(6, '0')}</b></div>
      <div class="c">${fecha(t.fecha)}</div>
      <hr>${lineasHTML(t.lineas)}
      ${t.descuento ? `<hr><div class="l"><span>Subtotal</span><span>${euros(t.bruto)}</span></div>
        <div class="l"><span>Dto. ${esc(t.promocion ? t.promocion.nombre : '')}${t.promocion && t.promocion.nota ? ' (' + esc(t.promocion.nota) + ')' : ''}</span><span>−${euros(t.descuento)}</span></div>` : ''}
      <hr><div class="l tot"><span>TOTAL</span><span>${euros(t.total)}</span></div>
      ${t.desglose_iva.map(d => `<div class="l"><span>Base ${d.tipo}%: ${euros(d.base)}</span><span>IVA ${euros(d.cuota)}</span></div>`).join('')}
      <hr>
      ${t.propina ? `<div class="l"><span>Propina (no incluida en la factura)</span><span>${euros(t.propina)}</span></div>` : ''}
      <div class="l"><span>${{ efectivo: 'Efectivo', tarjeta: 'Tarjeta', invitacion: 'Invitación', stripe: 'Tarjeta (online)' }[t.metodo] || t.metodo}</span><span>${euros(t.metodo === 'efectivo' ? t.entregado : t.total + (t.propina || 0))}</span></div>
      ${t.metodo === 'efectivo' ? `<div class="l"><span>Cambio</span><span>${euros(t.cambio)}</span></div>` : ''}
      <hr><div class="c">¡Gracias, padre! · oralepadre.com</div>
      ${valorar(t)}
      <div class="c peq">Huella: ${esc(t.hash.slice(0, 16))}</div>`;
  }

  // "¿Qué tal?" con QR que lleva a valorar ESTE ticket (si la librería de QR está cargada).
  function valorar(t) {
    const url = 'https://www.oralepadre.com/opinion/?t=' + t.id;
    if (window.qrcode && t.id) {
      try { const q = window.qrcode(0, 'L'); q.addData(url); q.make();
        return `<div class="c peq">Valóranos o pide tu factura con NIF:</div><div class="c" data-qr="${esc(url)}">${q.createSvgTag({ cellSize: 3, margin: 0 })}</div>`; } catch (e) {}
    }
    return '<div class="c peq">¿Qué tal? Cuéntanoslo en<br><b>oralepadre.com/opinion</b><br>¿Factura con NIF? Pídela en el local</div>';
  }

  // QR para PEDIR en la ticketera: lleva a la carta publicada ahora (www.oralepadre.com/pedir) para pegarlo en barra, ventana o mesas.
  // Locales con carta QR propia: el QR general lleva a esa carta (ver la carta y pedir para recoger en ventanilla si está activado).
  const CARTA_QR = { tomares: 'https://www.oralepadre.com/tomares/carta/' };
  function qrPedir(local) {
    local = local || 'tomares';
    const carta = CARTA_QR[local];
    const url = carta || 'https://www.oralepadre.com/pedir/?local=' + encodeURIComponent(local);
    let svg = '';
    if (window.qrcode) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 0 }); } catch (e) {} }
    return imprimir(carta
      ? `<div class="esp"></div><div class="c k">NUESTRA CARTA</div><div class="esp"></div>
      <div class="c">Escanea y mira la carta</div><div class="c">en tu móvil</div><div class="esp"></div>
      <div class="c" data-qr="${esc(url)}" data-qrt="9">${svg}</div><div class="esp"></div>
      <div class="c g">oralepadre.com/${esc(local)}/carta</div><div class="c peq">Órale Padre · ${esc(local)}</div><div class="esp"></div>`
      : `<div class="esp"></div><div class="c k">PIDE AQUÍ</div><div class="esp"></div>
      <div class="c">Escanea, elige y pide</div><div class="c">desde tu móvil</div><div class="esp"></div>
      <div class="c" data-qr="${esc(url)}" data-qrt="9">${svg}</div><div class="esp"></div>
      <div class="c g">oralepadre.com/pedir</div><div class="c peq">Órale Padre · ${esc(local)}</div><div class="esp"></div>`);
  }

  // QR NAVIDAD: un ticket por código; el cliente rasca y gana algo para su próxima visita (www.oralepadre.com/rasca).
  function qrNavidad(local, codigos) {
    return imprimir((codigos || []).map(c => {
      const url = 'https://www.oralepadre.com/rasca/?q=' + encodeURIComponent(c); let svg = '';
      if (window.qrcode) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 0 }); } catch (e) {} }
      return `<div class="esp"></div><div class="c k">FELICES FIESTAS</div><div class="esp"></div>
      <div class="c">Rasca una bola y gana algo</div><div class="c">para tu próxima visita</div><div class="esp"></div>
      <div class="c" data-qr="${esc(url)}" data-qrt="8">${svg}</div><div class="esp"></div>
      <div class="c g">Todas llevan premio</div><div class="c peq">Un solo uso. Válido desde mañana.</div><div class="c peq">Bases: oralepadre.com/rasca</div><div class="esp"></div>`; }).join('<div class="corte"></div>'));
  }

  // QR de MESA: cada mesa tiene su código (mesas.qr_token); el cliente ve la carta y su cuenta, llama al camarero,
  // pide (si el local tiene qr_pedidos) y paga. Con térmica: un ticket por mesa. Sin térmica: hojas A6 en el navegador.
  const urlMesa = (local, m) => `https://www.oralepadre.com/mesa/?l=${encodeURIComponent(local)}&m=${encodeURIComponent(m.id)}&k=${encodeURIComponent(m.qr_token || '')}`;
  function qrMesas(local, lista, nombreLocal) {
    lista = (lista || []).filter(m => m && m.qr_token);
    if (!lista.length) return 0;
    if (modo() === 'epson' || (modo() === 'rawbt' && esAndroid)) {
      lista.forEach(m => {
        let svg = '';
        if (window.qrcode) { try { const q = window.qrcode(0, 'M'); q.addData(urlMesa(local, m)); q.make(); svg = q.createSvgTag({ cellSize: 5, margin: 0 }); } catch (e) {} }
        imprimir(`<div class="esp"></div><div class="c k">${esc(m.nombre)}</div><div class="esp"></div>
          <div class="c">Escanea para ver la carta,</div><div class="c">pedir y pagar desde el móvil</div><div class="esp"></div>
          <div class="c" data-qr="${esc(urlMesa(local, m))}" data-qrt="7">${svg}</div><div class="esp"></div>
          <div class="c peq">También puedes llamar al camarero</div><div class="c peq">Órale Padre ${esc(nombreLocal || local)}</div><div class="esp"></div>`);
      });
      return lista.length;
    }
    if (!window.qrcode) { alert('No se ha cargado el generador de QR. Recarga la página.'); return 0; }
    const w = window.open('', '_blank'); if (!w) { alert('Permite las ventanas emergentes para imprimir los QR.'); return 0; }
    const hojas = lista.map(m => { const q = window.qrcode(0, 'M'); q.addData(urlMesa(local, m)); q.make();
      return `<section><h1>${esc(m.nombre)}</h1><p>Escanea para ver la carta, pedir y pagar</p><div class="qr">${q.createSvgTag({ cellSize: 8, margin: 0, scalable: true })}</div>
        <small>Órale Padre ${esc(nombreLocal || local)} · también puedes llamar al camarero desde aquí</small></section>`; }).join('');
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>QR de las mesas</title>
      <style>body{font-family:Archivo,Arial,sans-serif;text-align:center;margin:0;color:#241a1c}section{padding:28px 20px;page-break-after:always;break-after:page}
      h1{font-size:52px;margin:0 0 6px;color:#7C2430}p{font-size:20px;margin:0 0 20px}.qr svg{width:290px;height:290px}small{display:block;margin-top:16px;font-size:14px;color:#6b5b5e}
      @page{size:A6;margin:7mm}</style></head><body>${hojas}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
    return lista.length;
  }
  const tieneTermica = () => modo() === 'epson' || (modo() === 'rawbt' && esAndroid);

  // Comandas en papel al enviar a cocina: si este equipo tiene una térmica (Epson por red o RawBT) y nadie ha
  // elegido otra cosa, se imprime una comanda con todo. Con pantalla de Comandas en cocina, elegir "No imprimir".
  const prefComanda = () => { const def = modo() === 'epson' || modo() === 'rawbt' ? 'separada' : 'no';   // por defecto: un ticket para cocina y otro para barra
    try { return localStorage.getItem('op-imprimir-comanda') || def; } catch (e) { return def; } };
  Object.assign(window.OP, { imprimir, abrirCajon, ajustesImpresora, comandasPorPuesto, prefComanda, ticketComanda: comanda, restoComanda, ticketPrecuenta: precuenta, ticketFactura: factura, imprimirQrPedir: qrPedir, imprimirQrNavidad: qrNavidad, cartaQr: l => CARTA_QR[l] || null, imprimirQrMesas: qrMesas, tieneTermica, _escpos: escpos });
})();
