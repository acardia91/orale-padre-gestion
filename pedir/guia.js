/* ÓRALE PADRE · Ayuda guiada del Admin y del portal de gestión.
   Pone un botón «Ayuda» (y la tecla ?) que abre, para la pantalla en la que estás:
     · «Explícame esta pantalla paso a paso»: oscurece todo y va enmarcando cada parte;
     · para qué sirve la pantalla y cómo se hacen las cosas;
     · preguntas rápidas.
   El TPV y Comandas tienen la suya en ayuda.js (mismo aspecto). */
(function () {
  'use strict';
  const enAdmin = !!document.getElementById('a-nav');
  const enPortal = document.body.dataset.guia === 'portal';
  if (!enAdmin && !enPortal) return;

  const faq = lista => lista.map(([p, r]) => `<details class="ay-faq"><summary>${p}</summary><p>${r}</p></details>`).join('');

  /* ── Contenido: una entrada por pantalla ──
     titulo · que (para qué sirve) · como (pasos por escrito) · pasos (recorrido: [selector, título, texto]) · faq */
  const ADMIN = {
    entrar: {
      titulo: 'Entrar al Admin',
      que: 'El Admin es para encargados y dirección. Se entra con <b>email y contraseña</b> (no con PIN).',
      como: ['Escribe tu email de trabajo y tu contraseña.', 'Si no te acuerdas de la contraseña, otro encargado te pone una nueva en <b>Usuarios</b>.', '¿Sólo quieres practicar? Entra en modo <b>demo</b>: nada de lo que hagas es real.'],
      pasos: [],
      faq: [['He olvidado la contraseña', 'Pídele a Alex o a Rafa que te pongan una nueva en Admin → Usuarios → «Poner contraseña nueva a alguien del equipo».'], ['¿Y el PIN?', 'El PIN es para el TPV. Aquí siempre email y contraseña.']],
    },
    general: [
      ['#a-nav', 'Menú de secciones', 'Todo el Admin está aquí. Va por grupos: el día a día, el dinero, la carta y las compras, los canales y el local. Con <b>Buscar</b> llegas a cualquier cosa escribiéndola.'],
      ['.org', 'Local', 'Cambia de local aquí. Con <b>Todos</b> ves los números juntos; las secciones de un local concreto te pedirán cuál.'],
      ['.a-ir-tpv', 'Ir al TPV y a Comandas', 'Atajos para abrir el TPV de sala o la pantalla de cocina.'],
      ['#op-ayuda', 'Ayuda', 'Este botón, en cualquier pantalla, te explica lo que estás viendo. También con la tecla <b>?</b>.'],
    ],
    panel: {
      titulo: 'Panel',
      que: 'Un vistazo al día: cuánto se ha vendido, cómo se cobra, qué hay pendiente y atajos a lo que más se hace.',
      como: ['Elige el periodo arriba a la derecha (Hoy, Ayer, 7 días, Este mes).', 'Mira los avisos de <b>Pendiente de revisar</b>: son cosas que necesitan a alguien.', 'Usa las <b>Acciones rápidas</b> para ir directo a lo que quieres hacer.'],
      pasos: [['#pn-avisos', 'Pendiente de revisar', 'Lo que necesita tu atención: avisos de delivery, reseñas sin responder, cajas descuadradas…'], ['#pn-kpis', 'Los números', 'Ventas, gasto en producto, margen, tickets y delivery del periodo elegido.'], ['#pn-rapidas', 'Acciones rápidas', 'Atajos: marcar agotados, cambiar el horario, pausar pedidos online, poner PIN…'], ['#pn-graf', 'Ventas', 'Cómo van las ventas a lo largo del periodo.'], ['#pn-cobro', 'Cómo se cobra', 'Efectivo, tarjeta y online.'], ['#pn-top', 'Lo más vendido', 'Los productos que más salen.']],
      faq: [['Las ventas salen a 0', 'Mira el periodo elegido y el local de arriba. En modo demo todo empieza vacío.'], ['¿Por qué el margen sale raro?', 'El margen usa el coste de cada producto. Si faltan costes, ponlos en Carta y productos (o «Traer costes del escandallo»).']],
    },
    resumen: {
      titulo: 'Ventas y facturas',
      que: 'Lo vendido con el IVA desglosado, las facturas simplificadas (tickets), las facturas con NIF y el paquete para la gestoría.',
      como: ['Elige las fechas <b>Desde / Hasta</b>.', 'Para la gestoría: elige el mes y pulsa <b>Descargar Excel</b>.', 'Si un cliente pide factura con NIF: <b>+ Factura de un ticket</b> y pon el número del ticket.'],
      pasos: [['#r-desde', 'Periodo', 'Desde qué día hasta qué día quieres ver.'], ['#r-kpis', 'Totales', 'Ventas, base, IVA y tickets del periodo.'], ['#r-gestoria', 'Paquete para la gestoría', 'Un Excel con todo el mes listo para mandar.'], ['#r-top', 'Lo más vendido', 'Productos ordenados por ventas.'], ['#r-facturas', 'Facturas simplificadas', 'Todos los tickets. Toca uno para verlo o reimprimirlo.'], ['#fc-nueva', 'Factura con NIF', 'Convierte un ticket en factura completa con los datos fiscales del cliente.'], ['#r-anul', 'Anulaciones', 'Lo que se anuló o canceló, con su motivo.']],
      faq: [['Un cliente quiere factura de hace días', 'Pulsa <b>+ Factura de un ticket</b>, escribe el número del ticket y sus datos fiscales.'], ['¿Qué le mando a la gestoría?', 'El Excel del mes (Paquete para la gestoría). Lleva ventas, IVA, facturas y cierres.']],
    },
    informes: {
      titulo: 'Informes',
      que: 'Cómo va el negocio frente al periodo anterior: canales, categorías, productos con su margen, horas fuertes y quién cobra.',
      como: ['Elige el rango con los botones (7 días, 30 días, Este mes…).', 'Las flechas verdes y rojas comparan con el periodo anterior.', 'Busca un producto concreto en la tabla de Productos.'],
      pasos: [['#in-kpis', 'Resumen', 'Los grandes números frente al periodo anterior.'], ['#in-canales', 'Por canal', 'Sala, web, Uber, Glovo…'], ['#in-calor', 'Cuándo se vende', 'Mapa de calor por día y hora: verás las horas fuertes.'], ['#in-prods', 'Productos', 'Ventas, coste y margen de cada producto.'], ['#in-mc', 'Margen por canal', 'Lo que de verdad os queda tras comisiones.'], ['#in-emp', 'Quién cobra', 'Ventas por persona del equipo.']],
      faq: [['El margen de delivery parece bajo', 'Revisa las comisiones en <b>Ajustes</b> del bloque Margen por canal.']],
    },
    resenas: {
      titulo: 'Reseñas',
      que: 'Las reseñas de Google de cada local y lo que valoran los clientes de su pedido o ticket.',
      como: ['Mira primero las de menos estrellas: son las que hay que responder.', 'Compara locales en «Por local».'],
      pasos: [['#gg-kpis', 'Google', 'Nota media y número de reseñas.'], ['#gg-lista', 'Últimas reseñas de Google', 'Para leerlas y responder desde Google.'], ['#rs-kpis', 'Valoraciones propias', 'Lo que dicen los clientes al valorar su pedido o ticket.'], ['#rs-lista', 'Comentarios', 'Cada valoración con su comentario.']],
      faq: [['¿Se responde desde aquí?', 'No: las de Google se responden en Google Business. Aquí se ven todas juntas.']],
    },
    delivery: {
      titulo: 'Delivery',
      que: 'Uber Eats y Glovo de cada local día a día. Un agente vuelca los datos cada mañana con el resumen del día anterior.',
      como: ['Mira «Lo importante» para el resumen rápido.', '<b>Rentabilidad real</b>: lo que os queda tras comisiones y promociones.', 'Si faltan datos, revisa que el admin esté abierto en Chrome para el agente.'],
      pasos: [['#dl-kpis', 'Totales', 'Pedidos, ventas y ticket medio.'], ['#dl-claves', 'Lo importante', 'Las claves del periodo en una línea cada una.'], ['#dl-rent', 'Rentabilidad real', 'Ventas menos comisiones, promos y coste de producto.'], ['#dl-ajustes', 'Ajustes', 'Comisiones de cada plataforma.'], ['#dl-graf', 'Ventas por día', 'La evolución diaria.'], ['#dl-dias', 'Día a día', 'Tabla completa por día.']],
      faq: [['No hay datos de hoy', 'El agente vuelca el día anterior a las 10:30. Hoy aparece mañana.']],
    },
    pedidos: {
      titulo: 'Pedidos',
      que: 'Todos los pedidos: web para recoger y comandas de sala. Se actualiza solo.',
      como: ['Filtra por canal o estado.', 'Toca un pedido para ver el detalle.'],
      pasos: [['#pd-canal', 'Canal', 'Web, sala, QR…'], ['#pd-estado', 'Estado', 'Nuevo, preparando, listo, entregado, cancelado.'], ['#pd-kpis', 'Totales', 'Cuántos pedidos y cuánto suman.'], ['#pd-lista', 'Lista', 'Toca uno para ver lo que lleva.']],
      faq: [['Un pedido web no aparece en cocina', 'Mira su estado aquí y en Comandas. Si está «nuevo», cocina aún no lo ha aceptado.']],
    },
    analisis: {
      titulo: 'Análisis y costes',
      que: 'Cuánto se vende, cuánto se gasta en producto y cuánto queda, por meses y por días, sumando el local, Uber y Glovo. Todo sin IVA.',
      como: ['<b>Por meses</b> enseña el último año; toca un mes y verás sus días.', 'La segunda gráfica es el % de coste: la línea marca el objetivo del 30 %.', 'Lo <b>rayado</b> es coste estimado, no real. Se arregla poniendo costes en Escandallos.'],
      pasos: [['#an-kpis', 'Resumen', 'Ventas sin IVA, gasto en producto, margen, comisiones de delivery, lo que te queda y cuánto del coste es real.'], ['#an-ventas', 'Ventas por canal', 'Cada barra es un mes o un día, repartido en Local, Uber y Glovo.'], ['#an-fc', '% de coste', 'Por debajo de la línea del 30 % es sano.'], ['#an-canales', 'Qué deja cada canal', 'Ventas menos producto y comisiones.'], ['#an-ver-tabla', 'Tabla', 'Los mismos datos en números.']],
      faq: [['¿Por qué sin IVA?', 'El IVA no es tuyo. El coste de producto siempre se compara con la venta sin IVA.'], ['Sale mucho «estimado»', 'Faltan costes en Escandallos, o ese día no hay detalle de productos (Last App o delivery).'], ['Faltan días', 'Uber, Glovo y Last App los trae el agente cada mañana con el día anterior.']],
    },
    recomendaciones: {
      titulo: 'Recomendaciones',
      que: 'Lo que conviene mejorar en cada local, sacado de sus propios datos y comparado con lo que funciona en hostelería.',
      como: ['<b>Urgente</b> es lo que cuesta dinero o clientes ya. <b>Mejorar</b>, lo que está fuera de la referencia. <b>Ideas</b>, oportunidades. <b>Va bien</b>, lo que no hay que tocar.', 'Abre «Por qué y qué hacer» para ver los pasos, y el botón te lleva a la pantalla donde se arregla.', 'Marca <b>Hecho</b> lo que resuelvas: se queda atenuado en este navegador.', 'La carta se analiza <b>por categoría</b>: cada producto se compara con los de su grupo, por unidades y por los <b>euros</b> que deja. Los días se comparan con su <b>mismo día de la semana</b>. En delivery se mira la <b>comisión efectiva</b>: todo lo que se queda la plataforma, promociones y anuncios incluidos.'],
      pasos: [['.rc-resumen', 'Nota del local', 'De 0 a 100: baja con cada punto urgente o a mejorar. Al lado, los datos clave del periodo.'], ['.rc-filtros', 'Filtros', 'Ver sólo lo urgente, lo mejorable, las ideas o lo que va bien.'], ['.rc-lista', 'Recomendaciones', 'Cada tarjeta trae el dato, el porqué y los pasos.'], ['[data-rcdias="56"]', 'Periodo', 'Analiza 28 o 56 días.']],
      faq: [['¿De dónde salen las referencias?', 'Son las habituales del sector: food cost 28–32 %, 7 de cada 10 tickets con bebida, incidencias de delivery por debajo del 3–4 %, Google 4,5 o más.'], ['Sale poco o nada', 'Hacen falta ventas con productos (TPV o web) y costes puestos en Escandallos para que el análisis sea completo.']],
    },
    escandallos: {
      titulo: 'Escandallos',
      que: 'Cuánto cuesta hacer cada producto de la carta de este local, con las recetas de <b>app.oralepadre.com</b>. Las recetas se cambian allí; aquí sólo se leen.',
      como: ['Los productos <b>en rojo</b> no tienen coste: el Panel los estima con el % de Delivery → Ajustes.', 'Toca un producto para ver su receta (ingredientes, cantidad y precio) o enlazarlo con otra receta si el nombre no coincide.', 'Las bebidas y lo que no tiene receta se ponen <b>a mano</b>.'],
      pasos: [['#es-kpis', 'Resumen', 'Cuántos productos tienen coste de receta, cuántos a mano y cuántos están sin coste, y el food cost medio.'], ['#es-filtro', 'Filtro', 'Elige «Sin coste» para ver sólo lo que falta.'], ['#es-tabla', 'Productos', 'Toca uno para ver la receta, enlazarla o poner el coste a mano.'], ['[data-estab="recetas"]', 'Recetas', 'En «Recetas» ves las de app.oralepadre con su desglose.']],
      faq: [['He cambiado una receta y aquí no cambia', 'Pulsa «Volver a leer recetas». Si aparece «Receta cambiada», pulsa «Actualizar con la receta».'], ['¿Qué es el food cost?', 'Coste del producto entre su precio sin IVA. Lo sano es 30 % o menos.']],
    },
    carta: {
      titulo: 'Carta y productos',
      que: 'Lo que cambies aquí sale en la web de pedidos, en el TPV y en la carta del QR <b>cuando pulses Publicar</b>.',
      como: ['Toca un producto para editarlo (precio, foto, alérgenos, agotado…).', 'Los cambios quedan en «Cambios sin publicar» hasta que pulses <b>Publicar carta</b>.', 'Las pestañas cambian entre productos, grupos de extras y categorías.'],
      pasos: [['#c-buscar', 'Buscar', 'Escribe parte del nombre.'], ['#c-filtro-cat', 'Categoría', 'Filtra por categoría.'], ['#c-lista', 'Productos', 'Toca uno para editar precio, foto, alérgenos, extras o marcarlo agotado.'], ['#c-nuevo', 'Nuevo producto', 'Añade un producto a la carta.'], ['.pestanas', 'Pestañas', 'Productos, grupos de extras (salsas, toppings…) y categorías.'], ['#c-qr', 'QR de la carta', 'Saca el QR para que los clientes vean la carta.'], ['#c-publicar', 'Publicar', 'Sube los cambios a la web, el TPV y el QR. <b>Sin publicar no se ve nada.</b>']],
      faq: [['He cambiado un precio y no sale', 'Falta pulsar <b>Publicar carta</b>.'], ['Me he equivocado', 'Pulsa <b>Descartar</b> antes de publicar y vuelve todo como estaba.'], ['Se ha acabado algo', 'Abre el producto y marca «Agotado». O más rápido: botón Agotados del TPV.']],
    },
    control: {
      titulo: 'Control y caja',
      que: 'Lo que conviene vigilar: productos quitados tras mandarlos a cocina, cuentas anuladas, pre-cuentas, PIN fallidos y cierres de caja.',
      como: ['Filtra por tipo de aviso.', 'Revisa los cierres de caja: el descuadre sale en rojo.'],
      pasos: [['#ct-kpis', 'Resumen', 'Cuántos avisos de cada tipo.'], ['#ct-tipo', 'Tipo', 'Filtra lo que quieres revisar.'], ['#ct-lista', 'Registro', 'Quién, cuándo, qué y por qué.'], ['#ct-cierres', 'Cierres de caja', 'Contado, esperado y descuadre de cada cierre.']],
      faq: [['¿Qué es un «PIN fallido»?', 'Alguien metió mal un PIN. Muchos seguidos pueden ser alguien probando PIN ajenos.']],
    },
    clientes: {
      titulo: 'Clientes',
      que: 'Quien ha pedido por la web o ha reservado, con su historial.',
      como: ['Busca por nombre, email o teléfono.', 'Exporta la lista en CSV si la necesitas.'],
      pasos: [['#cl-buscar', 'Buscar', 'Nombre, email o teléfono.'], ['#cl-kpis', 'Resumen', 'Clientes, repetidores y gasto medio.'], ['#cl-lista', 'Lista', 'Toca uno para ver su historial.'], ['#cl-csv', 'Exportar', 'Descarga la lista.']],
      faq: [['Un cliente pide que borremos sus datos', 'Avisa a dirección: hay que hacerlo según la ley de protección de datos.']],
    },
    promos: {
      titulo: 'Promociones',
      que: 'Descuentos que el camarero puede aplicar al cobrar en el TPV. Cada ticket guarda qué promoción se usó.',
      como: ['<b>+ Nueva promoción</b>: nombre, tipo (% o €) y cuándo vale.', 'Desactívala con el interruptor cuando termine.'],
      pasos: [['#pm-nueva', 'Nueva promoción', 'Crea un descuento nuevo.'], ['#pm-lista', 'Promociones', 'Toca una para editarla; el interruptor la activa o desactiva.']],
      faq: [['El camarero no ve la promo', 'Comprueba que está activa y que vale para ese día y hora.']],
    },
    plano: {
      titulo: 'Plano del local',
      que: 'Coloca las mesas como están en el local. Es lo que ve el TPV.',
      como: ['Arrastra para mover; tira de la esquina azul para cambiar el tamaño.', 'Toca una mesa para cambiar nombre, comensales o forma.', 'Pulsa <b>Guardar plano</b> al terminar.'],
      pasos: [['#p-zonas', 'Zonas', 'Sala, terraza, barra… Cada una con su plano.'], ['#lienzo', 'El plano', 'Arrastra las mesas. Con una seleccionada, las flechas la mueven poco a poco.'], ['#props', 'Propiedades', 'Nombre, comensales, forma, tamaño, girar, duplicar o eliminar.'], ['#p-guardar', 'Guardar', 'Hasta que no guardes, el TPV sigue con el plano anterior.']],
      faq: [['He movido mesas sin querer', 'Pulsa <b>Descartar</b> antes de guardar.'], ['No puedo borrar una mesa', 'Si tiene una cuenta abierta, ciérrala antes en el TPV.']],
    },
    local: {
      titulo: 'Local y horario',
      que: 'Datos que ven los clientes, pagos online, QR de mesa, reservas y horario de pedidos para recoger.',
      como: ['Cambia lo que necesites y pulsa <b>Guardar</b>.', 'Para pausar los pedidos online, desmarca «Aceptar pedidos online».'],
      pasos: [['#l-form', 'Datos del local', 'Nombre, teléfono, dirección y datos fiscales.'], ['#l-acepta', 'Pedidos online', 'Desmárcalo para pausar la web si hay mucho lío.'], ['#l-qr-imprimir', 'QR de mesa', 'Imprime los QR para pedir y pagar desde el móvil.'], ['#l-reservas', 'Reservas', 'Activa o desactiva las reservas online.'], ['#l-horario', 'Horario', 'Cuándo se aceptan pedidos para recoger.'], ['#l-guardar', 'Guardar', 'Nada cambia hasta que guardas.']],
      faq: [['Hoy cerramos antes', 'Cambia el horario de hoy y guarda. Acuérdate de dejarlo como estaba mañana.']],
    },
    usuarios: {
      titulo: 'Usuarios',
      que: 'Quién entra en el TPV, en Comandas y en este panel, y en qué locales.',
      como: ['<b>Equipo del TPV</b>: cada persona tiene usuario (su nombre) y PIN. <b>🔑 PIN</b> para ponerlo o cambiarlo.', '<b>Cuentas con email</b>: encargados y dirección, que entran al Admin.', 'Para quitar a alguien, desactívalo: su acceso se corta al momento.'],
      pasos: [['#eq-lista', 'Equipo del TPV', 'Personas que entran con usuario y PIN. Toca una para editar su rol, locales o PIN.'], ['#eq-nuevo', '+ Persona', 'Da de alta a alguien nuevo: el usuario es su nombre en minúsculas.'], ['#eq-pines', 'Poner PIN a todos', 'Para dar PIN a varias personas de una vez.'], ['#u-lista', 'Cuentas con email', 'Quién entra al Admin y con qué rol en cada local.'], ['#u-form', 'Añadir a alguien', 'Email, contraseña inicial, rol y locales.'], ['#rc-form', 'Contraseña nueva', 'Si alguien del equipo la ha olvidado.'], ['#pw-form', 'Mi contraseña', 'Cambia la tuya.']],
      faq: [['Alguien se va de la empresa', 'Desactívalo en el Equipo y quítale los locales en Cuentas con email. Se corta al momento.'], ['¿Encargado o empleado?', 'Encargado puede autorizar descuentos, invitaciones, anulaciones y cerrar caja con su PIN. Empleado no.'], ['El PIN no funciona', 'Tras 5 fallos espera 15 minutos. Tras 15 fallos en un día, ponle un PIN nuevo.']],
    },
    reservas: {
      titulo: 'Reservas',
      que: 'Las de la web entran solas. Las de teléfono o en persona, añádelas aquí.',
      como: ['Cambia de día con ‹ › o pulsa <b>Hoy</b>.', '<b>+ Nueva reserva</b> para apuntar una por teléfono.', 'En Ajustes decides aforo, duración y antelación de las reservas online.'],
      pasos: [['#rv-dia', 'Día', 'El día que estás viendo.'], ['#rv-nueva', 'Nueva reserva', 'Apunta una reserva de teléfono o en persona.'], ['#rv-ocup', 'Ocupación', 'Cuánta gente hay por hora.'], ['#rv-lista', 'Lista', 'Las reservas del día. Toca una para cambiarla o cancelarla.'], ['#rc-guardar', 'Ajustes de reservas online', 'Aforo, duración y antelación. Guarda al terminar.'], ['#re-fecha', 'Días especiales', 'Cierra un día o cambia su aforo (festivos, eventos).']],
      faq: [['Un día cerramos', 'En Días especiales pon la fecha, marca «Cerrado» y Añadir. La web no dejará reservar.']],
    },
    elige: {
      titulo: 'Elige un local',
      que: 'Esta sección es de un local concreto. Toca el local que quieres ver.',
      como: ['Toca el local.', 'Para volver a ver todos, usa el selector de arriba.'],
      pasos: [['#el-locales', 'Locales', 'Toca el que quieres.']],
      faq: [],
    },
  };

  const PORTAL = {
    portal: {
      titulo: 'Gestión de Órale Padre',
      que: 'La puerta de entrada a las herramientas del equipo. Toca la que necesites.',
      como: ['<b>TPV</b>: tablet de sala. Mesas, comandas y cobro.', '<b>TPV móvil</b>: camareros con su móvil. Se entra con <b>usuario y PIN</b>.', '<b>Comandas</b>: la pantalla de cocina.', '<b>Admin</b>: encargados y dirección. Se entra con email y contraseña.', 'Instala la app en el aparato para abrirla a pantalla completa.'],
      pasos: [['a[href="/tpv/"]', 'TPV', 'La tablet de sala: mesas, comandas a cocina y cobro.'], ['a[href="/tpv/?movil"]', 'TPV móvil', 'Para camareros desde su móvil: entras con tu <b>usuario</b> (tu nombre) y tu <b>PIN</b>.'], ['a[href="/comandas/"]', 'Comandas', 'La pantalla de cocina: pedidos de sala y web.'], ['a[href="/admin/"]', 'Admin', 'Ventas, carta, horario, usuarios… Sólo encargados.'], ['#instalar', 'Instalar la app', 'Ponla en la pantalla de inicio y se abre como una app.']],
      faq: [['¿Cuál es mi usuario?', 'Tu nombre en minúsculas (Angy → angy). El PIN te lo pone un encargado.'], ['He olvidado el PIN', 'Pídele a un encargado que te ponga uno nuevo en Admin → Usuarios.'], ['¿Puedo practicar sin tocar nada real?', 'Sí: en el TPV, «Practicar sin tocar nada real» (modo demo).']],
    },
  };

  const GUIA = enAdmin ? ADMIN : PORTAL;
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && el.closest('[hidden]') === null && getComputedStyle(el).visibility !== 'hidden'; };
  function actual() {
    if (enPortal) return 'portal';
    const ent = document.getElementById('vista-entrar'); if (ent && !ent.hidden) return 'entrar';
    const s = [...document.querySelectorAll('section.sec[data-sec]')].find(x => !x.hidden);
    return s && GUIA[s.dataset.sec] ? s.dataset.sec : 'panel';
  }

  /* ── Ventana de ayuda ── */
  const dlg = document.createElement('dialog'); dlg.id = 'dlg-ayuda'; dlg.className = 'op-guia';
  document.body.appendChild(dlg);
  function abrir() {
    const k = actual(), g = GUIA[k];
    const hayTour = pasosDe(k).length > 0;
    dlg.innerHTML = `<div class="ay-cab"><div><small class="og-ante">Ayuda</small><h2>${g.titulo}</h2></div><button type="button" class="ay-x" aria-label="Cerrar">✕</button></div>
      <div class="ay-cuerpo">
        <p class="og-que">${g.que}</p>
        ${hayTour ? '<button type="button" class="ay-paso">▶ Explícame esta pantalla paso a paso</button>' : ''}
        <h3>Cómo se hace</h3><ol>${g.como.map(x => `<li>${x}</li>`).join('')}</ol>
        ${g.faq.length ? '<h3>Preguntas rápidas</h3>' + faq(g.faq) : ''}
        <p class="og-pie">Consejo: pulsa <kbd>?</kbd> en el teclado para abrir esta ayuda en cualquier pantalla.</p>
      </div>`;
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener('click', e => {
    if (e.target.closest('.ay-x') || e.target === dlg) dlg.close();
    if (e.target.closest('.ay-paso')) { dlg.close(); empiezaTour(actual()); }
  });

  /* ── Recorrido guiado ── */
  function pasosDe(k) {
    const propios = (GUIA[k] && GUIA[k].pasos) || [];
    const lista = enAdmin && k !== 'entrar' ? [...propios, ...ADMIN.general] : propios;
    return lista.map(([sel, t, txt]) => ({ el: document.querySelector(sel), t, txt })).filter(p => visible(p.el));
  }
  let tour = null;
  function cierraTour() { if (!tour) return; tour.nodos.forEach(n => n.remove()); removeEventListener('resize', tour.pon); removeEventListener('scroll', tour.pon, true); tour = null; }
  function empiezaTour(k) {
    cierraTour();
    const pasos = pasosDe(k); if (!pasos.length) return abrir();
    const velo = document.createElement('div'); velo.className = 'tour-velo';
    const marco = document.createElement('div'); marco.className = 'tour-marco';
    const caja = document.createElement('div'); caja.className = 'tour-caja'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-live', 'polite');
    document.body.append(velo, marco, caja);
    let i = 0;
    const pon = () => {
      const p = pasos[i]; const r = p.el.getBoundingClientRect(); const m = 6;
      const H0 = innerHeight; const top0 = Math.max(r.top, 6), bot0 = Math.min(r.bottom, H0 - 6);
      Object.assign(marco.style, { left: r.left - m + 'px', top: top0 - m + 'px', width: r.width + 2 * m + 'px', height: Math.max(bot0 - top0, 20) + 2 * m + 'px' });
      const ult = i === pasos.length - 1;
      caja.innerHTML = `<span class="tour-flecha"></span><small>Paso ${i + 1} de ${pasos.length}</small><h4>${p.t}</h4><p>${p.txt}</p>
        <div class="tour-puntos">${pasos.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="tour-bts"><button type="button" class="tour-x">Salir</button><span style="display:flex;gap:8px">${i ? '<button type="button" class="ant">‹ Atrás</button>' : ''}
        <button type="button" class="sig">${ult ? 'Terminar ✓' : 'Siguiente ›'}</button></span></div>`;
      const W = innerWidth, H = innerHeight, cw = caja.offsetWidth, ch = caja.offsetHeight;
      const abajo = bot0 + m + 18 + ch < H || top0 - m - 18 - ch < 0;
      let top = abajo ? bot0 + m + 16 : top0 - m - 16 - ch;
      if (top + ch > H - 8) top = Math.max(8, H - ch - 8);
      const cx = r.left + r.width / 2; const left = Math.min(Math.max(12, cx - cw / 2), W - cw - 12);
      caja.className = 'tour-caja ' + (abajo ? 'abajo' : 'arriba'); Object.assign(caja.style, { top: top + 'px', left: left + 'px' });
      caja.querySelector('.tour-flecha').style.left = Math.min(Math.max(14, cx - left - 12), cw - 38) + 'px';
      caja.querySelector('.sig').focus({ preventScroll: true });
    };
    const ir = n => { i = n; pasos[i].el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); setTimeout(pon, 320); requestAnimationFrame(pon); };
    caja.addEventListener('click', e => {
      if (e.target.closest('.sig')) { if (i < pasos.length - 1) ir(i + 1); else cierraTour(); }
      else if (e.target.closest('.ant')) ir(i - 1);
      else if (e.target.closest('.tour-x')) cierraTour();
    });
    velo.onclick = () => { if (i < pasos.length - 1) ir(i + 1); else cierraTour(); };
    tour = { nodos: [velo, marco, caja], pon }; addEventListener('resize', pon); addEventListener('scroll', pon, true);
    ir(0);
  }
  addEventListener('keydown', e => {
    if (tour) {
      if (e.key === 'Escape') cierraTour();
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); tour.nodos[2].querySelector('.sig')?.click(); }
      if (e.key === 'ArrowLeft') tour.nodos[2].querySelector('.ant')?.click();
      return;
    }
    const t = e.target; const escribiendo = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (e.key === '?' && !escribiendo && !document.querySelector('dialog[open]:not(#dlg-ayuda)')) { e.preventDefault(); abrir(); }
  });

  /* ── Estilos propios (el resto lo da estilo.css) ── */
  const css = document.createElement('style');
  css.textContent = `
    .tour-velo{position:fixed;inset:0;z-index:9990}
    .tour-marco{position:fixed;z-index:9991;pointer-events:none}
    .tour-caja{position:fixed;z-index:9992;width:min(380px,calc(100vw - 24px));padding:18px 20px 16px;font-size:15.5px;line-height:1.45;color:#1D1D1F}
    .tour-caja small{display:block;font-weight:600;text-transform:uppercase;font-size:11.5px}
    .tour-caja h4{margin:3px 0 6px}
    .tour-caja p{margin:0 0 12px;color:#3A3A3C}
    .tour-caja .tour-bts{display:flex;gap:8px;justify-content:space-between;align-items:center}
    .tour-caja button{border:1px solid;background:#fff;padding:9px 16px;font-weight:600;font-size:14.5px;color:#1D1D1F;cursor:pointer}
    .tour-caja button.sig{color:#fff}
    .tour-caja .tour-x{border:0!important;background:none;color:#6E6E73;padding:9px 4px}
    .tour-flecha{position:absolute;width:0;height:0;border:12px solid transparent}
    .tour-caja.abajo .tour-flecha{top:-24px}
    .tour-caja.arriba .tour-flecha{bottom:-24px}
    .tour-puntos{display:flex;gap:5px;margin:0 0 12px}
    .tour-puntos i{width:6px;height:6px;border-radius:99px;background:rgba(0,0,0,.14);transition:width .25s,background .25s}
    .tour-puntos i.on{width:18px;background:#7C2430}
    #dlg-ayuda.op-guia{width:min(640px,94vw);max-height:88dvh;padding:0;border:0;overflow:hidden;color:#1D1D1F}
    #dlg-ayuda.op-guia .ay-cab{display:flex;align-items:center;justify-content:space-between;gap:10px}
    #dlg-ayuda.op-guia .ay-cab h2{margin:0}
    #dlg-ayuda.op-guia .og-ante{display:block;font-size:12px;font-weight:600;color:#7C2430;text-transform:uppercase;letter-spacing:.06em}
    #dlg-ayuda.op-guia .ay-x{border:0;cursor:pointer}
    #dlg-ayuda.op-guia .ay-cuerpo{padding:4px 24px 22px;overflow:auto;max-height:calc(88dvh - 80px);font-size:15.5px;line-height:1.5}
    #dlg-ayuda.op-guia .og-que{font-size:17px;color:#3A3A3C;margin:16px 0 4px}
    #dlg-ayuda.op-guia h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#8E8E93;margin:22px 0 8px}
    #dlg-ayuda.op-guia ol{margin:0;padding-left:20px}
    #dlg-ayuda.op-guia li{margin:0 0 8px}
    #dlg-ayuda.op-guia .ay-paso{display:block;width:100%;margin:16px 0 0;padding:15px;border:0;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
    #dlg-ayuda.op-guia .ay-faq{border:1px solid;margin:0 0 8px}
    #dlg-ayuda.op-guia .ay-faq summary{padding:13px 15px;font-weight:600;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px}
    #dlg-ayuda.op-guia .ay-faq summary::-webkit-details-marker{display:none}
    #dlg-ayuda.op-guia .ay-faq summary::after{content:'+';color:#7C2430;font-size:20px;line-height:1;transition:transform .2s}
    #dlg-ayuda.op-guia .ay-faq[open] summary::after{transform:rotate(45deg)}
    #dlg-ayuda.op-guia .ay-faq p{margin:0;padding:0 15px 13px;color:#3A3A3C}
    #dlg-ayuda.op-guia .og-pie{margin:20px 0 0;font-size:13px;color:#8E8E93}
    #dlg-ayuda.op-guia kbd{font:600 12px ui-monospace,Menlo,monospace;border:1px solid rgba(0,0,0,.15);border-bottom-width:2px;border-radius:6px;padding:1px 6px;background:#fafafa}
    .op-b-ayuda{display:inline-flex;align-items:center;gap:6px}
    .op-b-ayuda i{display:grid;place-items:center;width:18px;height:18px;border-radius:99px;background:#7C2430;color:#fff;font:700 12px/1 -apple-system,BlinkMacSystemFont,sans-serif;font-style:normal}
    .op-flota{position:fixed;right:18px;bottom:18px;z-index:60;display:inline-flex;align-items:center;gap:8px;border:0;border-radius:99px;padding:12px 18px 12px 14px;background:rgba(29,29,31,.92);color:#fff;font:600 15px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);cursor:pointer;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);transition:transform .15s}
    .op-flota:active{transform:scale(.96)}
    .op-flota i{display:grid;place-items:center;width:22px;height:22px;border-radius:99px;background:#fff;color:#1D1D1F;font-style:normal;font-weight:800;font-size:13px}`;
  document.head.appendChild(css);

  /* ── Botones ── */
  if (enAdmin) {
    const salir = document.getElementById('a-salir');
    if (salir) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'op-ayuda'; b.className = 'b b-mini op-b-ayuda';
      b.title = 'Ayuda de esta pantalla (tecla ?)'; b.innerHTML = '<i>?</i> Ayuda'; b.onclick = abrir;
      salir.parentNode.insertBefore(b, salir);
    }
    const ent = document.getElementById('vista-entrar');
    if (ent) {
      const f = document.createElement('button'); f.type = 'button'; f.className = 'op-flota'; f.innerHTML = '<i>?</i> Ayuda'; f.onclick = abrir;
      ent.appendChild(f);
    }
  } else {
    const f = document.createElement('button'); f.type = 'button'; f.id = 'op-ayuda'; f.className = 'op-flota'; f.innerHTML = '<i>?</i> Ayuda'; f.onclick = abrir;
    document.body.appendChild(f);
  }
  window.OP = window.OP || {}; window.OP.guia = abrir;
})();
