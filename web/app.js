// Navegación y arranque de la pantalla.
import { h, api, icono, boton, entrada, trabajando, fallo, dialogo } from './piezas.js';
import * as presupuestos from './presupuestos.js';
import { clientes, tarifas } from './listas.js';
import { ajustes } from './ajustes.js';

export const app = { estado: null, async refrescar() { app.estado = await api('GET', 'estado'); return app.estado; } };
const secciones = [
  { id: 'presupuestos', nombre: 'Presupuestos', icono: 'document_text', pantalla: presupuestos.lista, ficha: presupuestos.editor },
  { id: 'clientes', nombre: 'Clientes', icono: 'people', pantalla: clientes },
  { id: 'tarifas', nombre: 'Tarifas', icono: 'tag', pantalla: tarifas },
  { id: 'ajustes', nombre: 'Ajustes', icono: 'settings', pantalla: ajustes },
];
const raiz = document.getElementById('app'), principal = h('main', { id: 'principal', tabindex: '-1' });
const alPintar = []; // ampliaciones sin sección propia
let actual = null, fichaAbierta = null;

export function leerRuta() {
  const [camino, q] = location.hash.replace(/^#\/?/, '').split('?');
  const [seccion, id] = camino.split('/');
  return { seccion: seccion || 'presupuestos', id: Number(id) || null, q: new URLSearchParams(q || '') };
}
/** Cambia la dirección. `callado` no vuelve a pintar (por ejemplo, al escribir en el buscador). */
export function ir(seccion, { id, q, callado } = {}) {
  const s = new URLSearchParams(Object.entries(q || {}).filter(([, v]) => v)).toString();
  const nueva = `#/${seccion}${id ? '/' + id : ''}${s ? '?' + s : ''}`;
  if (callado) history.replaceState(null, '', nueva); else if (location.hash !== nueva) location.hash = nueva; else pintar();
}
/** Cierra la ficha y vuelve a la lista con sus filtros. */
export function volver() { const r = leerRuta(); if (r.id) ir(r.seccion, { q: Object.fromEntries(r.q) }); }

async function pintar() {
  const r = leerRuta(), s = secciones.find((x) => x.id === r.seccion) || secciones[0];
  if (fichaAbierta && fichaAbierta.clave !== s.id + r.id) { const f = fichaAbierta; fichaAbierta = null; f.el.cerrar('ruta'); }
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#/' + s.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = s.nombre;
  const clave = s.id + '?' + r.q;
  if (actual?.clave !== clave || !r.id) {
    const cambia = actual?.id !== s.id;
    actual = { clave, id: s.id };
    const foco = principal.contains(document.activeElement) && document.activeElement.getAttribute('href');
    try { await s.pantalla(principal, { q: r.q, app, ir, cambia }); } catch (e) { fallo(e); principal.replaceChildren(h('div.vacio', {}, h('h2', {}, 'No se ha podido cargar'), h('p', {}, e.message), boton('Reintentar', { clase: 'principal', onclick: () => { actual = null; pintar(); } }))); }
    if (cambia) principal.scrollTop = 0;
    if (foco && document.activeElement === document.body) principal.querySelector(`[href="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true }); // al cerrar una ficha se sigue donde se estaba
  }
  if (r.id && s.ficha && !fichaAbierta) {
    const el = await s.ficha(r.id, { app, ir, volver, alCerrar: (v) => { fichaAbierta = null; if (v !== 'ruta') volver(); } });
    if (el) fichaAbierta = { clave: s.id + r.id, el }; else volver();
  }
}

function entrar() {
  const c = entrada('Contraseña', { tipo: 'password', autocomplete: 'current-password' }), b = boton('Entrar', { clase: 'principal', type: 'submit' });
  raiz.replaceChildren(h('form.puerta', { onsubmit: async (e) => { e.preventDefault(); await trabajando(b, 'Entrando', () => api('POST', 'entrar', { clave: c.campo.value }).then(() => location.reload(), (x) => c.error(x.message))); } }, h('img', { src: '/marca.svg', alt: '' }), h('h1', {}, 'Presupuestos'), c, b));
  c.campo.focus();
}

async function arrancar() {
  const r = await fetch('/api/estado', { headers: { 'X-App': '1' } }).catch(() => null);
  if (r?.status === 401) return entrar();
  if (!r?.ok) { raiz.replaceChildren(h('div.vacio', {}, h('h2', {}, 'La app no responde'), h('p', {}, r?.headers.get('content-type')?.includes('json') ? (await r.json()).error : 'Comprueba que sigue abierta y recarga la página.'), boton('Recargar', { clase: 'principal', onclick: () => location.reload() }))); return; }
  app.estado = await r.json();
  for (const m of app.estado.modulos) {
    const css = h('link', { rel: 'stylesheet', href: `/modulos/${m.id}/app.css` }); document.head.append(css);
    const cod = await import(`/modulos/${m.id}/app.js`);
    if (cod.iniciar) alPintar.push(cod.iniciar);
    if (cod.pantalla) secciones.splice(1, 0, { id: m.id, nombre: m.nombre, icono: m.icono || 'document_text', pantalla: cod.pantalla, ficha: cod.ficha });
  }
  // Dos dibujos por sección: de línea, y relleno cuando estás en ella.
  const enlaceDe = (s) => { const i = icono(s.icono); i.style.setProperty('--lleno', `url(/iconos/${s.icono}_20_filled.svg)`); return h('a', { href: '#/' + s.id }, i, h('span', {}, s.nombre)); };
  raiz.replaceChildren(
    h('a.saltar', { href: '#principal', onclick: (e) => { e.preventDefault(); principal.focus(); } }, 'Ir al contenido'),
    h('nav', { 'aria-label': 'Secciones' }, h('div.marca', {}, h('img', { src: '/marca.svg', alt: '' }), h('span', {}, app.estado.empresa.nombre || 'Tu empresa')), h('div.secciones', {}, secciones.slice(0, -1).map(enlaceDe)), enlaceDe(secciones.at(-1))),
    principal);
  for (const f of alPintar) f({ app, raiz });
  addEventListener('hashchange', pintar);
  await pintar();
}
/** El nombre de la empresa, también en el menú. */
export function pintarMarca() { const m = document.querySelector('.marca span'); if (m) m.textContent = app.estado.empresa.nombre || 'Tu empresa'; }
export { dialogo };
arrancar();
