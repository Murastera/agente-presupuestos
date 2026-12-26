// Clientes y tarifas.
import { h, api, boton, botonIcono, entrada, campo, campoNumero, aviso, fallo, dialogo, buscador, vacio, esqueleto, trabajando, inicial, tabla, pastilla } from './piezas.js';
import { euros } from '/comun/dinero.js';

const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FILTROS = [{ valor: '', texto: 'Todos' }, { valor: 'eliminado', texto: 'Eliminados' }];

export async function clientes(caja, { q, ir, cambia }) {
  if (cambia) caja.replaceChildren(h('div.pagina', {}, esqueleto()));
  const borrados = q.get('estado') === 'eliminado';
  const [todos, presupuestos] = await Promise.all([api('GET', 'clientes' + (borrados ? '?eliminados' : '')), api('GET', 'presupuestos')]);
  const repintar = () => clientes(caja, { q, ir });
  const ficha = (c) => {
    const guardar = (k) => async (v, antes) => { try { c = await api('PATCH', 'clientes/' + c.id, { [k]: v }); aviso('Cliente guardado', { deshacer: () => api('PATCH', 'clientes/' + c.id, { [k]: antes }).then(repintar, fallo) }); } catch (e) { fallo(e); } };
    const suyos = presupuestos.filter((p) => plano(p.cliente) === plano(c.nombre));
    const datos = [['Nombre', 'nombre'], ['NIF', 'nif'], ['Correo', 'email'], ['Teléfono', 'telefono'], ['Dirección', 'direccion']];
    const d = dialogo({ titulo: c.nombre, clase: 'media', alCerrar: () => { setTimeout(repintar); }, contenido: h('div.dlg-cuerpo', {},
      h('div.datos', {}, datos.map(([n, k]) => h('div.dato', {}, h('span', { 'aria-hidden': 'true' }, n), campo(c[k], guardar(k), { nombre: n, vacio: 'Añadir', lineas: k === 'direccion' })))),
      suyos.length ? h('div', {}, h('h3', {}, 'Presupuestos'), h('div.lista.corta', {}, suyos.map((p) => h('a.renglon', { href: '#/presupuestos/' + p.id, onclick: () => d.cerrar() }, h('span.r-principal', {}, h('strong', {}, p.titulo || p.numero), h('span', {}, p.numero)), pastilla(p.estado), h('span.r-dinero', {}, euros(p.total)))))) : '',
      h('div.fila', {}, boton('Eliminar cliente', { ico: 'delete', onclick: async () => { try { await api('DELETE', 'clientes/' + c.id); d.cerrar(); aviso('Cliente eliminado', { deshacer: () => api('POST', `clientes/${c.id}/recuperar`, {}).then(repintar, fallo) }); } catch (e) { fallo(e); } } }))) });
  };
  const nuevo = () => {
    const n = entrada('Nombre o empresa'), m = entrada('Correo', { tipo: 'email', autocomplete: 'off' }), b = boton('Guardar cliente', { clase: 'principal', type: 'submit' });
    const d = dialogo({ titulo: 'Cliente nuevo', clase: 'media', contenido: h('form.dlg-cuerpo', { novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!n.campo.value.trim()) return n.error('Falta el nombre.'); await trabajando(b, 'Guardando', async () => { try { await api('POST', 'clientes', { nombre: n.campo.value, email: m.campo.value }); d.cerrar(); aviso('Cliente guardado'); repintar(); } catch (x) { fallo(x); } }); } }, n, m, h('div.fila', {}, b)) });
    n.campo.focus();
  };
  const lista = tabla('t-clientes', ['Cliente', 'Correo', 'Teléfono', 'NIF']);
  const pintar = (t) => {
    const v = todos.filter((c) => plano(`${c.nombre} ${c.nif} ${c.email} ${c.telefono}`).includes(plano(t)));
    lista.poner(v.map((c) => h('button.renglon', { type: 'button', onclick: () => (borrados ? api('POST', `clientes/${c.id}/recuperar`, {}).then(() => { aviso('Cliente recuperado'); repintar(); }, fallo) : ficha(c)) }, inicial(c.nombre), h('span.r-principal', {}, h('strong', {}, c.nombre)), h('span.r-dato', {}, h('span', {}, c.email), h('span', {}, c.telefono), h('span', {}, borrados ? 'Recuperar' : c.nif)))), 'cliente', 'clientes', t ? `Nada con «${t}».` : 'No hay clientes eliminados.');
  };
  caja.replaceChildren(h('div.pagina', {}, h('header.cabecera', {}, h('h1', {}, 'Clientes'), boton('Añadir cliente', { ico: 'add', clase: 'principal', onclick: nuevo })),
    todos.length || borrados ? [buscador({ vacio: 'Buscar cliente', alBuscar: pintar, filtros: FILTROS, filtro: q.get('estado') || '', alFiltrar: (v) => ir('clientes', { q: { estado: v } }) }), lista] : vacio('clientes', 'Aún no hay clientes', 'Se guardan solos al hacer un presupuesto. También se pueden añadir a mano.')));
  pintar('');
}

export async function tarifas(caja, { q, ir, app, cambia }) {
  if (cambia) caja.replaceChildren(h('div.pagina', {}, esqueleto()));
  const borrados = q.get('estado') === 'eliminado';
  let todas = await api('GET', 'tarifas' + (borrados ? '?eliminados' : '')), buscado = '';
  const repintar = () => tarifas(caja, { q, ir, app });
  const lista = h('div.tabla.tarifas');
  const fila = (t) => {
    const guardar = (k) => async (v, antes) => { try { Object.assign(t, await api('PATCH', 'tarifas/' + t.id, { [k]: v })); aviso('Tarifa guardada', { deshacer: () => api('PATCH', 'tarifas/' + t.id, { [k]: antes }).then(repintar, fallo) }); } catch (e) { fallo(e); repintar(); } };
    if (borrados) return h('div.t-fila', {}, h('span', {}, t.concepto), h('span', {}, t.unidad), h('span.num', {}, euros(t.precio)), h('span'), botonIcono('arrow_undo', 'Recuperar ' + t.concepto, { onclick: () => api('POST', `tarifas/${t.id}/recuperar`, {}).then(() => { aviso('Tarifa recuperada'); repintar(); }, fallo) }));
    return h('div.t-fila', {}, campo(t.concepto, guardar('concepto'), { nombre: 'Concepto', clase: 'fuerte' }), campo(t.unidad, guardar('unidad'), { nombre: 'Unidad de ' + t.concepto, vacio: 'ud' }), campoNumero(t.precio, guardar('precio'), { nombre: 'Precio de ' + t.concepto, moneda: true, vacio: 'Precio' }), campoNumero(t.iva, guardar('iva'), { nombre: 'IVA de ' + t.concepto, porciento: true, min: 0, max: 10000, obligatorio: true }),
      botonIcono('delete', 'Eliminar ' + t.concepto, { onclick: async () => { try { await api('DELETE', 'tarifas/' + t.id); todas = todas.filter((x) => x !== t); pintar(); aviso('Tarifa eliminada', { deshacer: () => api('POST', `tarifas/${t.id}/recuperar`, {}).then(repintar, fallo) }); } catch (e) { fallo(e); } } }));
  };
  const pintar = () => {
    const v = todas.filter((t) => plano(t.concepto).includes(plano(buscado)));
    lista.replaceChildren(h('div.t-cab', { 'aria-hidden': 'true' }, h('span', {}, 'Concepto'), h('span', {}, 'Unidad'), h('span.num', {}, 'Precio sin IVA'), h('span.num', {}, 'IVA'), h('span')), ...(v.length ? v.map(fila) : [h('p.nada', {}, buscado ? `Nada con «${buscado}».` : 'No hay tarifas eliminadas.')]));
  };
  const nueva = () => {
    const iva = app.estado.empresa.iva ?? 2100, n = entrada('Concepto', { vacio: 'Hora de oficial' }), p = entrada('Precio sin IVA', { inputmode: 'decimal', vacio: '38,00' }), u = entrada('Unidad', { valor: 'ud' }), b = boton('Guardar tarifa', { clase: 'principal', type: 'submit' });
    const d = dialogo({ titulo: 'Tarifa nueva', clase: 'media', contenido: h('form.dlg-cuerpo', { onsubmit: async (e) => {
      e.preventDefault();
      const { leer } = await import('/comun/dinero.js'), precio = p.campo.value.trim() ? leer(p.campo.value) : null;
      if (!n.campo.value.trim()) return n.error('Falta el concepto.');
      if (p.campo.value.trim() && precio === null) return p.error('Ese precio no se entiende. Ejemplo: 38,50');
      await trabajando(b, 'Guardando', async () => { try { await api('POST', 'tarifas', { concepto: n.campo.value, precio, unidad: u.campo.value, iva }); d.cerrar(); aviso('Tarifa guardada'); repintar(); } catch (x) { fallo(x); } });
    } }, n, h('div.dos', {}, p, u), h('div.fila', {}, b)) });
    n.campo.focus();
  };
  const pegar = () => {
    const t = entrada('Lista de precios', { tipo: 'area', rows: 9, vacio: 'Hora de oficial\t38,00\th\nPintura plástica\t6,50\tm²', ayuda: 'Copia las columnas en Excel y pégalas aquí: concepto, precio y unidad.' }), b = boton('Añadir a tarifas', { clase: 'principal', type: 'submit' });
    const d = dialogo({ titulo: 'Pegar desde Excel', clase: 'media', contenido: h('form.dlg-cuerpo', { onsubmit: async (e) => {
      e.preventDefault();
      await trabajando(b, 'Añadiendo', async () => {
        try {
          const r = await api('POST', 'tarifas/pegar', { texto: t.campo.value });
          if (!r.ids.length) return t.error(r.repetidas ? 'Todas esas tarifas ya estaban.' : 'No se encuentra ningún precio. Cada línea lleva el concepto y su precio.');
          d.cerrar();
          aviso(`${r.ids.length} tarifas añadidas${r.repetidas ? `, ${r.repetidas} ya estaban` : ''}${r.mal.length ? `, ${r.mal.length} sin precio claro` : ''}`, { dura: 9000, deshacer: () => Promise.all(r.ids.map((i) => api('DELETE', 'tarifas/' + i))).then(repintar, fallo) });
          repintar();
        } catch (x) { fallo(x); }
      });
    } }, t, h('div.fila', {}, b)) });
    t.campo.focus();
  };
  caja.replaceChildren(h('div.pagina', {}, h('header.cabecera', {}, h('h1', {}, 'Tarifas'), h('div.fila', {}, todas.length ? boton('Pegar desde Excel', { ico: 'table', onclick: pegar }) : '', boton('Añadir tarifa', { ico: 'add', clase: 'principal', onclick: nueva }))),
    todas.length || borrados ? [buscador({ vacio: 'Buscar tarifa', alBuscar: (t) => { buscado = t; pintar(); }, filtros: [{ valor: '', texto: 'Todas' }, { valor: 'eliminado', texto: 'Eliminadas' }], filtro: q.get('estado') || '', alFiltrar: (v) => ir('tarifas', { q: { estado: v } }) }), lista] : vacio('tarifas', 'Tus precios, siempre los mismos', 'Con tus tarifas guardadas, la IA usa tus precios en lugar de estimarlos.', boton('Pegar desde Excel', { ico: 'table', onclick: pegar }))));
  pintar();
}
