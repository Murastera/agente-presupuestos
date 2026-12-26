// La lista de presupuestos y el papel donde se editan.
import { h, api, boton, botonIcono, campo, campoNumero, campoFecha, selector, aviso, fallo, dialogo, menu, buscador, vacio, esqueleto, trabajando, entrada, inicial, cifra, tabla, icono, iconoColor, pastilla, nombresEstado, fecha, cuando, descargar } from './piezas.js';
import { euros, importeLinea, totales, porcentaje } from '/comun/dinero.js';
import { app, ir } from './app.js';
import { pedirConexion, guardarEmpresa, subirLogo, elegirArchivo } from './ajustes.js';

const EJEMPLOS = [
  ['Pintar un piso', 'Pintar un piso de 80 m² en Reus para Marta Soler, dos manos en blanco, 6,50 € el metro. Incluye proteger suelos y muebles. Se paga la mitad al empezar.'],
  ['Web para un restaurante', 'Web de 5 páginas para el restaurante Can Roca Vell: diseño 900 €, textos 250 € y mantenimiento de 12 meses a 35 € al mes. Entrega en tres semanas.'],
  ['Cambio de caldera', 'Cambiar la caldera de Josep Ferrer en Tarragona. Caldera de condensación a 1.450 € IVA incluido, 6 horas de mano de obra a 38 € y retirar la vieja.'],
];
let borrador = ''; // el texto escrito no se pierde al cambiar de sección

// ---------- Lista ----------
export async function lista(caja, { q, cambia }) {
  if (cambia) caja.replaceChildren(h('div.pagina', {}, esqueleto(6)));
  const estado = q.get('estado') || '', texto = q.get('q') || '';
  const pedir = (t) => api('GET', 'presupuestos?' + new URLSearchParams({ estado, q: t }));
  const [filas, todos] = await Promise.all([pedir(texto), estado || texto ? api('GET', 'presupuestos') : null]);
  const base = todos || filas, hay = base.length || estado || texto, anio = app.estado.hoy.slice(0, 4);
  const suma = (f) => base.filter(f).reduce((s, p) => s + p.total, 0);

  const area = h('textarea', { id: 'encargo', rows: 3, placeholder: 'Describe el trabajo como se lo contarías a un compañero: qué hay que hacer, para quién y los precios que ya sepas.', oninput: () => { borrador = area.value; }, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) crear(); } });
  area.value = borrador;
  const bCrear = boton('Crear con IA', { ico: 'sparkle', clase: 'principal', onclick: () => crear() });
  async function crear() {
    const t = area.value.trim();
    if (t.length < 4) { area.focus(); return aviso('Escribe primero qué trabajo hay que presupuestar.'); }
    if (!app.estado.ia) return pedirConexion('ia', () => { lista(caja, { q }).then(() => crearCon(t)); });
    crearCon(t);
  }
  async function crearCon(t) {
    const d = espera('Preparando el presupuesto');
    try { const p = await api('POST', 'presupuestos/ia', { texto: t }); if (d.parado) return; borrador = ''; d.cerrar('ya'); ir('presupuestos', { id: p.id }); } catch (e) { if (d.parado) return; d.cerrar('ya'); if (['ia-clave', 'ia-sin-conectar'].includes(e.codigo)) await app.refrescar().catch(() => {}); fallo(e); }
  }

  const cuerpo = tabla('t-presupuestos', ['Cliente', 'Número', 'Fecha', 'Estado', 'Total']);
  const pintar = (v, t) => {
    cuerpo.poner(v.map((p) => {
      return h('a.renglon', { href: `#/presupuestos/${p.id}${location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''}` }, inicial(p.cliente), h('span.r-principal', {}, h('strong', {}, p.cliente || 'Sin cliente'), h('span', {}, p.titulo || 'Sin título')), h('span.r-dato', {}, h('span', {}, p.numero), h('span', {}, fecha(p.fecha))), h('span.con-estado', {}, pastilla(p.estado)), h('span.r-dinero', {}, p.faltan ? h('em', {}, 'Faltan precios') : euros(p.total)));
    }), 'presupuesto', 'presupuestos', t ? `Nada con «${t}».` : 'No hay presupuestos en este estado.');
  };
  pintar(filas, texto);
  const filtros = [{ valor: '', texto: 'Todos' }, ...['borrador', 'enviado', 'aceptado', 'rechazado', 'caducado', 'eliminado'].map((e) => ({ valor: e, texto: nombresEstado[e] + (e === 'eliminado' ? 's' : ''), color: e }))];
  const exportarBoton = boton('Exportar', { ico: 'arrow_download', clase: 'gris', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => menu(exportarBoton, [{ texto: 'Excel', ico: 'table', valor: 'xlsx' }, { texto: 'CSV', ico: 'document_pdf', valor: 'csv' }].map((o) => ({ ...o, ico: 'table' })), (f) => descargar('presupuestos/exportar?' + new URLSearchParams({ formato: f, estado, q: leerQ() }))) });
  const leerQ = () => cuerpo.dataset.q ?? texto;

  caja.replaceChildren(h('div.pagina', {},
    h('header.cabecera', {}, h('h1', {}, 'Presupuestos'), boton('En blanco', { ico: 'add', onclick: async (e) => { try { const p = await api('POST', 'presupuestos', {}); ir('presupuestos', { id: p.id }); } catch (x) { fallo(x); } } })),
    h('section.encargo', { 'aria-label': 'Presupuesto con IA' }, h('label', { for: 'encargo' }, 'Nuevo presupuesto'), area, h('div.encargo-pie', {}, h('div.ejemplos', {}, hay ? '' : EJEMPLOS.map(([n, t]) => h('button', { type: 'button', onclick: () => { area.value = borrador = t; area.focus(); } }, n))), bCrear)),
    hay ? '' : primerosPasos(caja, q),
    hay ? [h('div.sumas', {}, [['Pendiente de respuesta', 'enviado', suma((p) => p.estado === 'enviado')], [`Aceptado en ${anio}`, 'aceptado', suma((p) => p.estado === 'aceptado' && p.fecha.startsWith(anio))]].map(([n, e, s]) => h('button', { type: 'button', onclick: () => ir('presupuestos', { q: { estado: estado === e ? '' : e } }), 'aria-pressed': String(estado === e) }, h('span', {}, n), cifra(s)))),
      h('div.fila-busca', {}, buscador({ valor: texto, vacio: 'Buscar cliente, trabajo o número', alBuscar: async (t) => { try { const v = await pedir(t); cuerpo.dataset.q = t; ir('presupuestos', { q: { estado, q: t }, callado: true }); pintar(v, t); } catch (e) { fallo(e); } }, filtros, filtro: estado, alFiltrar: (v) => ir('presupuestos', { q: { estado: v, q: leerQ() } }) }), exportarBoton), cuerpo] : ''));
}

function primerosPasos(caja, q) {
  const e = app.estado, repintar = () => lista(caja, { q });
  const paso = (hecho, titulo, texto, accion, hacer) => h('li', { class: hecho ? 'hecho' : '' }, hecho ? icono('checkmark_circle') : h('span.hueco', { 'aria-hidden': 'true' }), h('div', {}, h('strong', {}, titulo), h('span', {}, texto)), hecho ? h('span.solo-lector', {}, 'Hecho') : boton(accion, { onclick: hacer }));
  return h('section.pasos', { 'aria-label': 'Primeros pasos' }, h('h2', {}, 'Primeros pasos'), h('ul', {},
    paso(e.ia, 'Inteligencia artificial', 'Escribe las partidas por ti.', 'Conectar IA', () => pedirConexion('ia', repintar)),
    paso(e.empresa.nombre, 'Datos de tu empresa', 'Salen en la cabecera de cada presupuesto.', 'Completar', () => ir('ajustes')),
    paso(e.correo, 'Correo', 'Para enviar el PDF sin salir de aquí. Es opcional.', 'Conectar correo', () => pedirConexion('correo', repintar))));
}

/** Pantalla de espera con la forma del papel y los segundos que lleva. «Detener» deja de esperar. */
function espera(texto) {
  const seg = h('span.seg', {}, ''), inicio = Date.now();
  const d = dialogo({ nombre: texto, clase: 'espera', contenido: h('div.espera-caja', {}, h('div.papel-vacio', { 'aria-hidden': 'true' }, Array.from({ length: 9 }, () => h('i'))), h('div.espera-texto', { role: 'status' }, iconoColor('ia'), h('strong', {}, texto), seg, boton('Detener', { onclick: () => d.cerrar() }))), alCerrar: (v) => { if (v !== 'ya') { d.parado = true; aviso('Detenido'); } clearInterval(d.reloj); } });
  d.reloj = setInterval(() => { const s = Math.round((Date.now() - inicio) / 1000); seg.textContent = s < 25 ? `${s} segundos` : `${s} segundos. Está tardando más de lo normal.`; }, 500);
  return d;
}

// ---------- El papel ----------
export async function editor(id, { alCerrar }) {
  let p, clientes, cola = Promise.resolve(), pendientes = 0, d;
  try { [p, clientes] = await Promise.all([api('GET', 'presupuestos/' + id), api('GET', 'clientes')]); } catch (e) { fallo(e); return null; }
  const guardado = h('span.guardado', { role: 'status' }), papel = h('article.papel', { 'aria-label': 'Presupuesto' }), lado = h('aside.lado'), acciones = h('div.acciones');
  const cuerpo = h('div.editor', {}, h('header.barra', {}, botonIcono('arrow_left', 'Volver a la lista', { onclick: () => d.cerrar() }), h('strong.barra-num', {}, p.numero), guardado, acciones), h('div.mesa', {}, papel, lado));

  /** Cambia en la pantalla y guarda en orden. Si falla, vuelve a lo último guardado. */
  const cambiar = (parche, { texto, repintar } = {}) => {
    const antes = Object.fromEntries(Object.keys(parche).map((k) => [k, structuredClone(p[k])]));
    Object.assign(p, structuredClone(parche)); repintar ? pintar() : pintarCuentas();
    pendientes++; guardado.textContent = 'Guardando';
    const tarea = cola.then(() => api('PATCH', 'presupuestos/' + id, parche)).then((r) => {
      p.actividad = r.actividad; p.envio = r.envio;
      if (parche.cliente) { p.cliente = r.cliente; p.cliente_id = r.cliente_id; pintar(); }
      if (--pendientes === 0) guardado.textContent = 'Guardado';
    }, async (e) => { pendientes--; guardado.textContent = 'Sin guardar'; fallo(e); p = await api('GET', 'presupuestos/' + id).catch(() => p); pintar(); });
    cola = tarea;
    if (texto) aviso(texto, { deshacer: () => cambiar(antes, { repintar: true }) });
    return tarea;
  };
  const linea = (l, k) => (v) => cambiar({ lineas: p.lineas.map((x) => (x.id === l.id ? { ...x, [k]: v, ...(k === 'precio' && { estimado: false }) } : x)) }, { repintar: k === 'precio' && l.estimado });

  // --- Trozos del papel que se recalculan sin volver a pintar los campos ---
  let importes = new Map(), cajaTotales, cajaAvisos;
  const s = () => totales(p.lineas, p.irpf);
  function pintarCuentas() {
    for (const l of p.lineas) { const el = importes.get(l.id), i = importeLinea(l); if (el) el.textContent = i === null ? 'Sin precio' : euros(i), el.classList.toggle('falta', i === null); }
    const t = s();
    cajaTotales.replaceChildren(...[['Base imponible', euros(t.base)], ...t.ivas.map((i) => [`IVA ${porcentaje(i.tipo)}`, euros(i.cuota)]), ...(p.irpf ? [[`Retención IRPF ${porcentaje(p.irpf)}`, euros(-t.irpf)]] : [])].map(([a, b]) => h('div', {}, h('span', {}, a), h('span.num', {}, b))), h('div.total', {}, h('span', {}, 'Total'), h('span.num', {}, euros(t.total))));
    pintarAvisos(t);
  }
  function pintarAvisos(t = s()) {
    const est = p.lineas.filter((l) => l.estimado).length;
    cajaAvisos.replaceChildren(...[
      t.faltan ? h('div.revisar', {}, icono('warning'), h('p', {}, t.faltan === 1 ? 'Falta un precio. El total está incompleto.' : `Faltan ${t.faltan} precios. El total está incompleto.`)) : null,
      est ? h('div.revisar', {}, icono('warning'), h('p', {}, est === 1 ? 'Un precio lo ha estimado la IA.' : `${est} precios los ha estimado la IA.`), h('button.enlace', { type: 'button', onclick: () => cambiar({ lineas: p.lineas.map((l) => ({ ...l, estimado: false })) }, { repintar: true, texto: 'Precios revisados' }) }, est === 1 ? 'Dar por bueno' : 'Dar por buenos')) : null,
      p.dudas.length ? h('div.dudas', {}, h('h3', {}, 'Por aclarar con el cliente'), h('ul', {}, p.dudas.map((x, i) => h('li', {}, h('span', {}, x), botonIcono('dismiss', 'Quitar esta duda', { onclick: () => cambiar({ dudas: p.dudas.filter((_, j) => j !== i) }, { repintar: true }) }))))) : null,
    ].filter(Boolean));
  }

  function pintarPapel() {
    const e = app.estado.empresa;
    importes = new Map(); cajaTotales = h('div.totales');
    papel.style.setProperty('--doc', e.color || '#2f54c4');
    const deEmpresa = (k, vacio, clase = '') => campo(e[k], async (v) => { try { await guardarEmpresa({ [k]: v }); aviso('Guardado para todos los presupuestos'); } catch (x) { fallo(x); } }, { nombre: 'Tu empresa: ' + vacio, vacio, clase, lineas: true });
    const deCliente = (k, vacio, clase = '') => campo(p.cliente[k], (v) => { cambiar({ cliente: k === 'nombre' ? { nombre: v } : { [k]: v } }); }, { nombre: 'Cliente: ' + vacio, vacio, clase, lineas: k === 'direccion' });
    // al cambiar un dato del cliente se manda solo ese dato: el resto lo completa el servidor
    const nombre = deCliente('nombre', 'Nombre del cliente', 'grande');
    sugerir(nombre, () => clientes, (c) => cambiar({ cliente: { nombre: c.nombre, nif: c.nif, direccion: c.direccion, email: c.email, telefono: c.telefono } }, { repintar: true }));
    const logo = h('button.logo', { type: 'button', 'aria-label': app.estado.logo ? 'Cambiar el logo' : 'Subir tu logo', onclick: () => elegirArchivo('image/*', async (f) => { await subirLogo(f); pintar(); }) }, app.estado.logo ? h('img', { src: '/api/logo?' + app.estado.logo, alt: '' }) : [icono('image_add'), h('span', {}, 'Tu logo')]);
    const fila = (l, i) => {
      const imp = h('span.l-importe.num'); importes.set(l.id, imp);
      const mas = botonIcono('more_horizontal', `Más opciones de ${l.concepto || 'la línea'}`, { 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => {
        l = p.lineas.find((x) => x.id === l.id); // lo último escrito, no lo que había al pintar
        const mover = (n) => { const v = [...p.lineas]; v.splice(i + n, 0, ...v.splice(i, 1)); cambiar({ lineas: v }, { repintar: true }); };
        menu(mas, [{ texto: l.descuento ? 'Cambiar descuento' : 'Poner descuento', ico: 'edit', hacer: () => descuento(l) }, i > 0 && { texto: 'Subir', ico: 'arrow_upload', hacer: () => mover(-1) }, i < p.lineas.length - 1 && { texto: 'Bajar', ico: 'arrow_download', hacer: () => mover(1) }, { texto: 'Duplicar', ico: 'copy', hacer: () => { const v = [...p.lineas]; v.splice(i + 1, 0, { ...l, id: nuevoId() }); cambiar({ lineas: v }, { repintar: true }); } }, { texto: 'Eliminar', ico: 'delete', peligro: true, hacer: () => cambiar({ lineas: p.lineas.filter((x) => x.id !== l.id) }, { repintar: true, texto: 'Línea eliminada' }) }]);
      } });
      const tipos = [...new Set([2100, 1000, 400, 0, l.iva])].sort((a, b) => b - a).map((v) => [v, porcentaje(v)]);
      return h('div.linea', { class: l.estimado ? 'estimada' : '' },
        h('div.l-concepto', {}, campo(l.concepto, (v) => { linea(l, 'concepto')(v); mas.setAttribute('aria-label', `Más opciones de ${v || 'la línea'}`); }, { nombre: 'Concepto', vacio: 'Concepto', clase: 'fuerte', lineas: true }), campo(l.detalle, linea(l, 'detalle'), { nombre: 'Detalle', vacio: 'Detalle', clase: 'menor', lineas: true }), l.descuento ? h('button.enlace', { type: 'button', onclick: () => descuento(l) }, `Descuento del ${porcentaje(l.descuento)}`) : ''),
        h('div.l-cantidad', {}, campoNumero(l.cantidad, linea(l, 'cantidad'), { nombre: 'Cantidad', dec: 3, obligatorio: true, min: -1e10, max: 1e10 }), campo(l.unidad, linea(l, 'unidad'), { nombre: 'Unidad', vacio: 'ud', clase: 'menor' })),
        h('div.l-precio', {}, campoNumero(l.precio, linea(l, 'precio'), { nombre: 'Precio', moneda: true, vacio: 'Precio', min: -1e10, max: 1e10 }), l.estimado ? h('span.marca-estimado', {}, 'Estimado') : ''),
        selector(l.iva, tipos, linea(l, 'iva'), { nombre: 'IVA', clase: 'l-iva' }), imp, mas);
    };
    papel.replaceChildren(
      h('div.p-cab', {}, h('div.p-empresa', {}, logo, deEmpresa('nombre', 'Nombre de tu empresa', 'grande'), deEmpresa('nif', 'NIF', 'menor'), deEmpresa('direccion', 'Dirección', 'menor'), deEmpresa('telefono', 'Teléfono', 'menor'), deEmpresa('email', 'Correo', 'menor')),
        h('div.p-doc', {}, h('h1', {}, 'Presupuesto'), h('span', {}, p.numero), h('div', {}, h('span', {}, 'Fecha'), campoFecha(p.fecha, (v) => cambiar({ fecha: v })), h('span', {}, 'Validez'), h('span.dias', {}, campoNumero(p.validez, (v) => cambiar({ validez: v }), { nombre: 'Días de validez', dec: 0, min: 1, max: 3650, obligatorio: true }), 'días')))),
      h('div.p-cliente', {}, h('span.p-rotulo', {}, 'Para'), nombre, h('div.p-dos', {}, deCliente('nif', 'NIF', 'menor'), deCliente('email', 'Correo', 'menor'), deCliente('direccion', 'Dirección', 'menor'), deCliente('telefono', 'Teléfono', 'menor'))),
      campo(p.titulo, (v) => cambiar({ titulo: v }), { nombre: 'Título del trabajo', vacio: 'Título del trabajo', clase: 'p-titulo', lineas: true }),
      h('div.lineas', {}, h('div.l-cab', { 'aria-hidden': 'true' }, ['Concepto', 'Cantidad', 'Precio', 'IVA', 'Importe', ''].map((x) => h('span', {}, x))), p.lineas.map(fila), h('button.nueva-linea', { type: 'button', onclick: () => { const n = nuevoId(); cambiar({ lineas: [...p.lineas, { id: n, concepto: '', detalle: '', cantidad: 1000, unidad: 'ud', precio: null, descuento: 0, iva: app.estado.empresa.iva ?? 2100, estimado: false }] }, { repintar: true }); papel.querySelectorAll('.l-concepto textarea.fuerte')[p.lineas.length - 1]?.focus(); } }, icono('add'), 'Añadir línea')),
      cajaTotales,
      h('div.p-notas', {}, h('span.p-rotulo', {}, 'Condiciones'), campo(p.notas, (v) => cambiar({ notas: v }), { nombre: 'Condiciones de este presupuesto', vacio: 'Condiciones de este presupuesto: pagos, plazos, exclusiones', clase: 'menor', lineas: true }), e.condiciones ? h('p.menor', {}, e.condiciones) : ''));
  }

  function descuento(l) {
    const c = campoNumero(l.descuento || null, () => {}, { nombre: 'Descuento', porciento: true, min: 0, max: 10000, clase: 'entrada', vacio: '10 %' });
    const dl = dialogo({ titulo: 'Descuento de la línea', clase: 'chica', contenido: h('form.dlg-cuerpo', { onsubmit: async (e) => { e.preventDefault(); const { leer } = await import('/comun/dinero.js'); const v = c.value.trim() ? leer(c.value) : 0; if (v === null || v < 0 || v > 10000) { c.classList.add('mal'); return aviso('El descuento va de 0 a 100.', { malo: true }); } dl.cerrar(); cambiar({ lineas: p.lineas.map((x) => (x.id === l.id ? { ...x, descuento: v } : x)) }, { repintar: true }); } }, c, h('div.fila', {}, boton('Aplicar descuento', { clase: 'principal', type: 'submit' }))) });
    c.focus();
  }

  function pintarLado() {
    cajaAvisos = h('div.avisos-papel');
    const area = h('textarea', { rows: 3, id: 'cambio-ia', placeholder: 'Añade dos horas de montaje y quita el transporte' }), b = boton('Cambiar', { ico: 'sparkle', onclick: async () => {
      const t = area.value.trim(); if (!t) return area.focus();
      if (!app.estado.ia) return pedirConexion('ia', () => b.click());
      await trabajando(b, 'Cambiando', async () => {
        await cola; const antes = structuredClone(p); papel.classList.add('ocupado');
        try { p = await api('POST', `presupuestos/${id}/ia`, { texto: t }); pintar(); aviso('Presupuesto cambiado', { dura: 12000, deshacer: () => cambiar({ titulo: antes.titulo, lineas: antes.lineas, notas: antes.notas, validez: antes.validez, dudas: antes.dudas, cliente: antes.cliente }, { repintar: true }) }); } catch (e) { fallo(e); } finally { papel.classList.remove('ocupado'); }
      });
    } });
    area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) b.click(); if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); area.blur(); } });
    const env = p.envio;
    lado.replaceChildren(cajaAvisos,
      env && ['fallo', 'sin_confirmar'].includes(env.estado) ? h('div.revisar.malo', {}, icono('warning'), h('p', {}, h('strong', {}, env.estado === 'fallo' ? 'No se ha enviado. ' : 'Envío sin confirmar. '), env.error || '')) : '',
      h('section.cambio', {}, h('label', { for: 'cambio-ia' }, 'Cambiar con IA'), area, b),
      h('section', {}, h('h3', {}, 'Retención IRPF'), selector(p.irpf, [...new Set([0, 700, 1500, p.irpf])].sort((a, z) => a - z).map((v) => [v, v ? porcentaje(v) : 'Sin retención']), (v) => cambiar({ irpf: v }), { nombre: 'Retención IRPF' })),
      h('section', {}, h('h3', {}, 'Actividad'), h('ul.actividad', {}, p.actividad.map((a) => h('li', {}, h('span', {}, a.texto), h('time', {}, cuando(a.cuando)))))));
  }

  function pintarAcciones() {
    const est = h('button.boton-estado', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Estado: ' + nombresEstado[p.estado], onclick: () => menu(est, ['borrador', 'enviado', 'aceptado', 'rechazado'].map((v) => ({ valor: v, texto: nombresEstado[v], color: v, marcado: v === p.estado })), (v) => v !== p.estado && cambiar({ estado: v }, { repintar: true, texto: 'Estado: ' + nombresEstado[v] }).then(() => { pintarLado(); pintarAvisos(); })) }, pastilla(p.estado), icono('chevron_down'));
    const mas = botonIcono('more_horizontal', 'Más opciones', { 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => menu(mas, [{ texto: 'Duplicar', ico: 'copy', hacer: async () => { try { await cola; const n = await api('POST', `presupuestos/${id}/duplicar`, {}); aviso(`Copia creada: ${n.numero}`); ir('presupuestos', { id: n.id }); } catch (e) { fallo(e); } } }, { texto: p.borrado ? 'Recuperar' : 'Eliminar', ico: p.borrado ? 'arrow_undo' : 'delete', peligro: !p.borrado, hacer: async () => { try { await cola; if (p.borrado) { await api('POST', `presupuestos/${id}/recuperar`, {}); aviso('Presupuesto recuperado'); } else { await api('DELETE', 'presupuestos/' + id); aviso('Presupuesto eliminado', { deshacer: () => api('POST', `presupuestos/${id}/recuperar`, {}).then(() => dispatchEvent(new HashChangeEvent('hashchange')), fallo) }); } d.cerrar(); } catch (e) { fallo(e); } } }]) });
    acciones.replaceChildren(est, boton('Descargar PDF', { ico: 'arrow_download', clase: 'b-pdf', onclick: async () => { document.activeElement?.blur(); await cola; descargar(`presupuestos/${id}/pdf`); } }), boton('Enviar', { ico: 'send', clase: 'principal', onclick: async () => { document.activeElement?.blur(); await cola; enviar(); } }), mas);
  }
  function pintar() { pintarPapel(); pintarLado(); pintarAcciones(); pintarCuentas(); }

  function enviar() {
    const t = s(), e = app.estado.empresa;
    if (!p.lineas.length || t.faltan) return aviso(p.lineas.length ? 'Hay líneas sin precio. Complétalas antes de enviar.' : 'El presupuesto está vacío.', { malo: true });
    if (!app.estado.correo) return pedirConexion('correo', enviar);
    const est = p.lineas.filter((l) => l.estimado).length, saludo = p.cliente.nombre ? `Hola, ${p.cliente.nombre}:` : 'Hola:';
    const para = entrada('Para', { valor: p.cliente.email || '', tipo: 'email', autocomplete: 'off' }), asunto = entrada('Asunto', { valor: `Presupuesto ${p.numero}${p.titulo ? ': ' + p.titulo : ''}` });
    const texto = entrada('Mensaje', { tipo: 'area', rows: 8, valor: `${saludo}\n\nTe envío el presupuesto${p.titulo ? ` de «${p.titulo}»` : ''}, con un total de ${euros(t.total)}. Va en el PDF adjunto.\n\nSi te encaja, me lo confirmas respondiendo a este correo. Cualquier duda, aquí estoy.\n\nUn saludo,\n${e.nombre || ''}`.trim() });
    const b = boton('Enviar presupuesto', { ico: 'send', clase: 'principal', type: 'submit' });
    const dl = dialogo({ titulo: 'Enviar por correo', clase: 'media', contenido: h('form.dlg-cuerpo', { novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault();
      await trabajando(b, 'Preparando', async () => {
        try {
          const env = await api('POST', `presupuestos/${id}/enviar`, { para: para.campo.value, asunto: asunto.campo.value, texto: texto.campo.value });
          dl.cerrar(); seguirEnvio(env);
          if (p.cliente.nombre && !p.cliente.email) cambiar({ cliente: { email: env.para } });
        } catch (x) { x.codigo === 'para' ? para.error(x.message) : fallo(x); }
      });
    } }, est ? h('div.revisar', {}, icono('warning'), h('p', {}, est === 1 ? 'Un precio lo ha estimado la IA. Al enviar lo das por bueno.' : `${est} precios los ha estimado la IA. Al enviar los das por buenos.`)) : '', para, asunto, texto, h('p.adjunto', {}, icono('attach'), `Presupuesto ${p.numero}.pdf`), h('div.fila', {}, b)) });
    (p.cliente.email ? b : para.campo).focus();
  }
  function seguirEnvio(env) {
    const quitar = aviso(`Enviando a ${env.para}`, { dura: 60000, deshacer: async () => { parado = true; try { await api('DELETE', 'envios/' + env.id); aviso('Envío cancelado'); enviar(); } catch (e) { fallo(e); } } });
    let parado = false;
    const mirar = async () => {
      if (parado) return;
      try {
        const r = await api('GET', 'envios/' + env.id);
        if (r.estado === 'espera') return void setTimeout(mirar, 700);
        if (r.estado === 'enviando') { quitar(); return void setTimeout(mirar, 700); }
        quitar(); p = await api('GET', 'presupuestos/' + id); if (d.isConnected) pintar();
        if (r.estado === 'enviado') aviso(`Enviado a ${r.para}`); else if (r.estado !== 'cancelado') aviso(r.error || 'No se ha podido enviar.', { malo: true });
      } catch (e) { fallo(e); }
    };
    setTimeout(mirar, 700);
  }

  pintar();
  guardado.textContent = '';
  d = dialogo({ nombre: 'Presupuesto ' + p.numero, clase: 'entera', contenido: cuerpo, alCerrar: (v) => { if (document.activeElement && cuerpo.contains(document.activeElement)) document.activeElement.blur(); cola.then(() => alCerrar(v)); } });
  papel.querySelector('.p-doc h1').setAttribute('tabindex', '-1'); papel.querySelector('.p-doc h1').focus({ preventScroll: true });
  return d;
}
const nuevoId = () => Math.random().toString(36).slice(2, 10);

/** Clientes que ya están, mientras se escribe el nombre. */
function sugerir(input, todos, elegir) {
  const caja = h('div.sugerencias', { hidden: true });
  const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  queueMicrotask(() => input.after(caja));
  input.addEventListener('input', () => {
    const t = plano(input.value.trim()), v = t ? todos().filter((c) => plano(c.nombre).includes(t)).slice(0, 5) : [];
    caja.hidden = !v.length;
    caja.replaceChildren(...v.map((c) => h('button', { type: 'button', onpointerdown: (e) => { e.preventDefault(); caja.hidden = true; input.poner(c.nombre); elegir(c); } }, h('strong', {}, c.nombre), h('span', {}, c.email || c.nif || ''))));
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !caja.hidden) { e.preventDefault(); const c = caja.querySelector('strong').textContent; caja.hidden = true; const x = todos().find((k) => k.nombre === c); input.poner(x.nombre); elegir(x); } });
  input.addEventListener('blur', () => { caja.hidden = true; });
}
