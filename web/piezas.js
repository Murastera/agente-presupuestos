// Las piezas de la pantalla. Todas las secciones usan estas y ninguna otra.
import { leer, numero, euros } from '/comun/dinero.js';

export function h(etiqueta, atributos = {}, ...hijos) {
  const [tag, ...clases] = etiqueta.split('.');
  const el = document.createElement(tag || 'div');
  if (clases.length) el.className = clases.join(' ');
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export function icono(nombre) {
  const el = h('span.ico', { 'aria-hidden': 'true' });
  el.style.setProperty('--ico', `url(/iconos/${nombre}_20_regular.svg)`);
  return el;
}
export const iconoColor = (nombre, clase = '') => h('img.ico-color', { src: `/iconos/${nombre}.svg`, alt: '', class: clase });
/** Círculo con las iniciales. Son adorno: no se leen en voz alta ni cuentan como texto. */
export const inicial = (nombre) => { const t = String(nombre || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter((x) => x.length > 2 || /^\p{Lu}/u.test(x)); return h('span.inicial', { 'aria-hidden': 'true', 'data-i': ((t[0]?.[0] || '') + (t[1]?.[0] || '')).toUpperCase() || '?', 'data-c': [...String(nombre || '')].reduce((s, c) => s + c.codePointAt(0), 0) % 4 }); };
/** Importe con los céntimos más pequeños. */
export const cifra = (c, moneda) => { const t = euros(c, moneda), i = t.lastIndexOf(','); return h('strong', {}, i < 0 ? t : [t.slice(0, i), h('small', {}, t.slice(i))]); };
/** Tabla blanca con el número de filas y los nombres de las columnas encima. */
export const tabla = (clase, columnas) => { const cuenta = h('p.cuenta', { role: 'status' }), filas = h('div'), el = h('div.lista.con-columnas', { class: clase }, cuenta, h('div.columnas-cab', { 'aria-hidden': 'true' }, columnas.map((c) => h('span', {}, c))), filas); el.poner = (v, uno, varios, nada) => { cuenta.textContent = `${v.length} ${v.length === 1 ? uno : varios}`; el.classList.toggle('sin-filas', !v.length); filas.replaceChildren(...(v.length ? v : [h('p.nada', {}, nada)])); }; return el; };
export const boton = (texto, { ico, clase = '', ...resto } = {}) => h('button.btn', { type: 'button', class: clase, ...resto }, ico && icono(ico), h('span', {}, texto));
export const botonIcono = (ico, nombre, resto = {}) => h('button.btn-ico', { type: 'button', 'aria-label': nombre, ...resto }, icono(ico));

// ---------- Hablar con el servidor ----------
export class ErrorApp extends Error { constructor(m, codigo) { super(m); this.codigo = codigo; } }
export async function api(metodo, camino, cuerpo) {
  const crudo = cuerpo instanceof Blob;
  let r;
  try {
    r = await fetch('/api/' + camino, { method: metodo, headers: { 'X-App': '1', ...(cuerpo !== undefined && !crudo && { 'Content-Type': 'application/json' }), ...(crudo && { 'Content-Type': cuerpo.type || 'application/octet-stream', 'X-Nombre': encodeURIComponent(cuerpo.name || '') }) }, body: crudo ? cuerpo : cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  } catch { throw new ErrorApp('La app no responde. Comprueba que sigue abierta.', 'sin-app'); }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (d.codigo === 'entrar') location.reload();
  throw new ErrorApp(d.error || 'Algo ha fallado. Vuelve a intentarlo.', d.codigo);
}
export function descargar(camino) { const a = h('a', { href: '/api/' + camino, download: '' }); document.body.append(a); a.click(); a.remove(); }

// ---------- Capas: diálogos, menús y avisos ----------
const abiertos = [];
const encima = () => abiertos.at(-1) || document.body;
const zona = h('div.avisos', { role: 'status', 'aria-live': 'polite' });

export function aviso(texto, { deshacer, accion, malo = false, dura } = {}) {
  const el = h('div.aviso', { class: malo ? 'malo' : '' }, h('span', {}, texto));
  const fuera = () => { clearTimeout(el.reloj); el.classList.add('fuera'); setTimeout(() => el.remove(), 180); };
  const [nombre, hacer] = deshacer ? ['Deshacer', deshacer] : accion || [];
  if (hacer) el.append(h('button', { type: 'button', onclick: () => { fuera(); hacer(); } }, nombre));
  else if (malo) el.append(h('button', { type: 'button', onclick: fuera }, 'Cerrar'));
  for (const x of [...zona.children]) if (!x.fijo) x.remove(); // uno cada vez; el de un envío en marcha se queda
  el.fijo = dura > 30000;
  zona.append(el); encima().append(zona);
  el.reloj = setTimeout(fuera, dura || (malo ? 9000 : hacer ? 7000 : 3200));
  return fuera;
}
export const fallo = (e) => { if (!(e instanceof ErrorApp)) console.error(e); aviso(e instanceof ErrorApp ? e.message : 'Algo ha fallado en la pantalla. Recarga la página.', { malo: true }); };

/** Abre un diálogo. `alCerrar` puede devolver false para no dejar cerrar. */
export function dialogo({ titulo, contenido, clase = '', alCerrar, nombre }) {
  const el = h('dialog', { class: clase, 'aria-label': nombre || titulo });
  let cerrado = false;
  const cerrar = (valor) => {
    if (cerrado || alCerrar?.(valor) === false) return;
    cerrado = true;
    abiertos.splice(abiertos.indexOf(el), 1);
    encima().append(zona);
    el.close(); el.remove();
  };
  if (titulo) el.append(h('header.dlg-cab', {}, h('h2', {}, titulo), botonIcono('dismiss', 'Cerrar', { onclick: () => cerrar() })));
  el.append(contenido);
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (!el.querySelector(':popover-open')) cerrar(); });
  let abajo = null;
  el.addEventListener('pointerdown', (e) => { abajo = e.target; });
  el.addEventListener('click', (e) => { if (e.target === el && abajo === el) cerrar(); });
  document.body.append(el); el.showModal(); abiertos.push(el);
  if (zona.children.length) el.append(zona);
  el.cerrar = cerrar;
  return el;
}

function flotar(ancla, contenido, { clase = '', alCerrar, ancho } = {}) {
  const p = h('div.flotante', { popover: 'auto', class: clase }, contenido);
  encima().append(p); p.showPopover();
  p.colocar = () => {
    const r = ancla.getBoundingClientRect(), m = 8;
    if (ancho) p.style.minWidth = Math.max(r.width, 160) + 'px';
    const w = p.offsetWidth, alto = p.offsetHeight;
    p.style.left = Math.max(m, Math.min(r.left, innerWidth - w - m)) + 'px';
    const cabe = r.bottom + 6 + alto <= innerHeight - m;
    p.style.top = Math.max(m, cabe ? r.bottom + 6 : r.top - alto - 6) + 'px';
  };
  p.addEventListener('toggle', (e) => { if (e.newState === 'closed') { ancla.setAttribute('aria-expanded', 'false'); if (p.contains(document.activeElement) || document.activeElement === document.body) ancla.focus?.(); p.remove(); alCerrar?.(); } });
  ancla.setAttribute('aria-expanded', 'true');
  return p;
}

/** Menú de opciones: [{texto, ico, valor, marcado, peligro, color, hacer}] */
export function menu(ancla, opciones, alElegir) {
  const lista = h('div.menu', { role: 'menu' });
  const p = flotar(ancla, lista, { ancho: true });
  for (const o of opciones.filter(Boolean)) {
    if (o.titulo) { lista.append(h('div.menu-titulo', {}, o.titulo)); continue; }
    lista.append(h('button.opcion', { type: 'button', role: o.marcado === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': o.marcado === undefined ? null : String(o.marcado), class: o.peligro ? 'peligro' : '', onclick: () => { p.hidePopover(); (o.hacer || alElegir)?.(o.valor); } },
      o.ico && icono(o.ico), o.color ? h('span.estado', { class: 'e-' + o.color }, o.texto) : h('span', {}, o.texto), o.marcado && icono('checkmark')));
  }
  p.colocar(); // con todo dentro, para saber cuánto ocupa
  const botones = [...lista.querySelectorAll('button')];
  (botones.find((b) => b.getAttribute('aria-checked') === 'true') || botones[0])?.focus();
  lista.addEventListener('keydown', (e) => {
    const i = botones.indexOf(document.activeElement), a = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: botones.length - 1 }[e.key];
    if (a !== undefined) { e.preventDefault(); botones[(a + botones.length) % botones.length].focus(); }
  });
  return p;
}

/** Selector propio: opciones [[valor, texto]]. */
export function selector(valor, opciones, alCambiar, { nombre, clase = '' } = {}) {
  const t = h('span', {}, opciones.find(([v]) => v === valor)?.[1] ?? '');
  const b = h('button.selector', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', class: clase, onclick: () => menu(b, opciones.map(([v, texto]) => ({ valor: v, texto, marcado: v === valor })), (v) => { b.poner(v); alCambiar(v); }) }, t, icono('chevron_down'));
  b.poner = (v) => { valor = v; t.textContent = opciones.find(([x]) => x === v)?.[1] ?? ''; b.setAttribute('aria-label', `${nombre}: ${t.textContent}`); };
  b.poner(valor);
  return b;
}

// ---------- Fechas ----------
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fecha = (f) => (f ? f.split('-').reverse().join('/') : '');
export const fechaLarga = (f) => `${Number(f.slice(8))} de ${MESES[f.slice(5, 7) - 1]} de ${f.slice(0, 4)}`;
export const mesLargo = (f) => { const m = MESES[f.slice(5, 7) - 1]; return m[0].toUpperCase() + m.slice(1) + ' de ' + f.slice(0, 4); };
export const cuando = (iso) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dosCifras = (n) => String(n).padStart(2, '0');
export function leerFecha(t) {
  const m = /^\s*(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})\s*$/.exec(t);
  if (!m) return null;
  const a = m[3].length === 2 ? '20' + m[3] : m[3], f = `${a}-${dosCifras(m[2])}-${dosCifras(m[1])}`, d = new Date(f + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === f ? f : null;
}
/** Botón con calendario. Se pulsa el mes para elegir mes y el año para elegir año. */
export function campoFecha(valor, alCambiar, { nombre = 'Fecha', clase = '', vacio = 'Sin fecha' } = {}) {
  const t = h('span'), b = h('button.selector', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', class: clase + ' de-fecha', onclick: abrir }, icono('calendar_ltr'), t);
  b.poner = (v) => { valor = v; t.textContent = v ? fecha(v) : vacio; b.setAttribute('aria-label', `${nombre}: ${v ? fechaLarga(v) : vacio}`); };
  b.poner(valor);
  function abrir() {
    const hoy = new Date(), hoyF = `${hoy.getFullYear()}-${dosCifras(hoy.getMonth() + 1)}-${dosCifras(hoy.getDate())}`;
    let [a, m] = (valor || hoyF).split('-').map(Number), vista = 'dias';
    const caja = h('div.calendario');
    const p = flotar(b, caja, { clase: 'con-calendario' });
    const elegir = (f) => { p.hidePopover(); b.poner(f); alCambiar(f); };
    const mover = (n) => { if (vista === 'dias') { m += n; if (m < 1) { m = 12; a--; } if (m > 12) { m = 1; a++; } } else a += vista === 'meses' ? n : n * 12; pintar(); };
    function pintar(foco) {
      const paso = vista === 'dias' ? 'mes' : vista === 'meses' ? 'año' : 'grupo de años';
      const cab = h('div.cal-cab', {}, botonIcono('chevron_left', `Ver ${paso} anterior`, { onclick: () => mover(-1) }),
        h('div', {}, vista === 'dias' && h('button', { type: 'button', onclick: () => { vista = 'meses'; pintar(); } }, MESES[m - 1]), h('button', { type: 'button', onclick: () => { vista = 'anios'; pintar(); } }, String(a))),
        botonIcono('chevron_right', `Ver ${paso} siguiente`, { onclick: () => mover(1) }));
      let cuerpo;
      if (vista === 'dias') {
        const primero = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7, dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
        cuerpo = h('div.cal-dias', {}, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h('span.cal-sem', { 'aria-hidden': 'true' }, d)), Array.from({ length: primero }, () => h('span')),
          Array.from({ length: dias }, (_, i) => { const f = `${a}-${dosCifras(m)}-${dosCifras(i + 1)}`; return h('button', { type: 'button', 'data-f': f, 'aria-label': fechaLarga(f), 'aria-pressed': String(f === valor), class: f === hoyF ? 'hoy' : '', onclick: () => elegir(f) }, String(i + 1)); }));
      } else if (vista === 'meses') cuerpo = h('div.cal-meses', {}, MESES.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(i + 1 === m), onclick: () => { m = i + 1; vista = 'dias'; pintar(); } }, x.slice(0, 3))));
      else cuerpo = h('div.cal-meses', {}, Array.from({ length: 12 }, (_, i) => a - 6 + i).map((x) => h('button', { type: 'button', 'aria-pressed': String(x === a), onclick: () => { a = x; vista = 'meses'; pintar(); } }, String(x))));
      caja.replaceChildren(cab, cuerpo, h('div.cal-pie', {}, h('button.enlace', { type: 'button', onclick: () => elegir(hoyF) }, 'Hoy')));
      const q = foco && caja.querySelector(`[data-f="${foco}"]`);
      (q || caja.querySelector('[aria-pressed="true"]') || caja.querySelector('.hoy') || cuerpo.querySelector('button'))?.focus();
    }
    caja.addEventListener('keydown', (e) => {
      const f = document.activeElement?.dataset.f, n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!f || !n) return;
      e.preventDefault();
      const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
      const s = d.toISOString().slice(0, 10); [a, m] = s.split('-').map(Number); pintar(s);
    });
    pintar(); p.colocar();
  }
  return b;
}

// ---------- Campos que se editan donde se ven ----------
/** Texto que se edita al pulsarlo. Guarda al salir; Escape deja el valor que había. */
export function campo(valor, alCambiar, { nombre, vacio = '', clase = '', lineas = false, alEscribir, tipo } = {}) {
  let antes = valor ?? '';
  const el = h(lineas ? 'textarea' : 'input', { class: 'campo ' + clase, 'aria-label': nombre, placeholder: vacio, autocomplete: 'off', spellcheck: lineas ? 'true' : 'false', ...(lineas ? { rows: 1 } : { type: 'text' }), ...(tipo && { inputmode: tipo }) });
  el.value = antes;
  const crecer = () => { if (lineas && !CSS.supports('field-sizing', 'content')) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  el.addEventListener('input', () => { crecer(); alEscribir?.(el.value); });
  el.addEventListener('blur', () => { const v = el.value.trim(); if (v !== antes) { const p = antes; antes = v; if (alCambiar(v, p) === false) { antes = p; } } });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el.value !== antes) { e.preventDefault(); e.stopPropagation(); el.value = antes; el.blur(); }
    if (e.key === 'Enter' && !lineas && !el.form) el.blur(); // en un formulario, Intro lo envía
  });
  el.poner = (v) => { antes = v ?? ''; el.value = antes; crecer(); };
  requestAnimationFrame(crecer);
  return el;
}
/** Número o importe. Lo que no se entiende se marca y no se guarda. `dec`: decimales con los que se guarda. */
export function campoNumero(valor, alCambiar, { dec = 2, moneda = false, porciento = false, min = -1e12, max = 1e12, obligatorio = false, ...o } = {}) {
  let quitar;
  const ver = (v) => (v === null || v === undefined ? '' : moneda ? euros(v) : numero(v, dec, dec === 3 || porciento) + (porciento ? ' %' : ''));
  const el = campo(ver(valor), (t) => {
    const v = t === '' && !obligatorio ? null : leer(t, dec);
    if ((t !== '' && v === null) || (v === null && obligatorio) || (v !== null && (v < min || v > max))) { el.classList.add('mal'); el.setAttribute('aria-invalid', 'true'); quitar?.(); quitar = aviso(t ? `«${t}» no es un número válido.` : 'Aquí hace falta un número.', { malo: true }); return false; }
    limpio(); el.poner(ver(v));
    if (v !== valor) { const p = valor; valor = v; alCambiar(v, p); }
  }, { ...o, tipo: 'decimal', clase: 'num ' + (o.clase || '') });
  const limpio = () => { quitar?.(); quitar = null; el.classList.remove('mal'); el.removeAttribute('aria-invalid'); };
  el.addEventListener('focus', () => el.select());
  el.addEventListener('input', limpio);
  const poner = el.poner; el.ponerValor = (v) => { valor = v; poner(ver(v)); limpio(); };
  return el;
}

/** Campo de formulario con su nombre encima y su error debajo. */
let nCampo = 0;
export function entrada(nombre, { valor = '', tipo = 'text', ayuda, vacio, alSalir, ...resto } = {}) {
  const id = 'c' + ++nCampo, i = h(tipo === 'area' ? 'textarea' : 'input', { id, class: 'entrada', placeholder: vacio, 'aria-describedby': id + 'a', ...(tipo !== 'area' && { type: tipo }), ...resto });
  i.value = valor;
  const pie = h('p.ayuda', { id: id + 'a' }, ayuda || ''), el = h('div.grupo', {}, h('label', { for: id }, nombre), i, pie);
  if (tipo === 'password') {
    const ojo = botonIcono('eye', 'Ver la contraseña', { onclick: () => { const v = i.type === 'password'; i.type = v ? 'text' : 'password'; ojo.replaceChildren(icono(v ? 'eye_off' : 'eye')); ojo.setAttribute('aria-label', v ? 'Ocultar la contraseña' : 'Ver la contraseña'); } });
    const caja = h('div.con-ojo'); i.replaceWith(caja); caja.append(i, ojo);
  }
  el.campo = i;
  el.error = (t) => { el.classList.toggle('mal', Boolean(t)); i.setAttribute('aria-invalid', String(Boolean(t))); pie.replaceChildren(t || ayuda || ''); if (t) i.focus(); };
  i.addEventListener('input', () => el.classList.contains('mal') && el.error(''));
  if (alSalir) i.addEventListener('change', () => alSalir(i.value.trim()));
  return el;
}

/** Botón que enseña que está trabajando y no deja pulsar dos veces. */
export async function trabajando(b, texto, fn) {
  if (b.disabled) return;
  const t = b.querySelector('span:last-child'), antes = t.textContent;
  b.disabled = true; b.classList.add('en-marcha'); t.textContent = texto;
  try { return await fn(); } finally { b.disabled = false; b.classList.remove('en-marcha'); t.textContent = antes; }
}

/** Buscador con el filtro dentro, a la derecha. */
export function buscador({ valor, alBuscar, vacio, filtros, filtro, alFiltrar, nombreFiltro = 'Filtrar' }) {
  let reloj;
  const i = h('input', { type: 'search', placeholder: vacio, 'aria-label': vacio, autocomplete: 'off', oninput: () => { clearTimeout(reloj); reloj = setTimeout(() => alBuscar(i.value.trim()), 180); } });
  i.value = valor || '';
  const actual = filtros?.find((f) => f.valor === filtro && !f.titulo);
  const b = filtros && h('button.filtro', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `${nombreFiltro}${filtro ? ': ' + actual?.texto : ''}`, class: filtro ? 'puesto' : '', onclick: () => menu(b, filtros.map((f) => (f.titulo ? f : { ...f, marcado: f.valor === filtro })), alFiltrar) }, icono('filter'), h('span', {}, filtro ? actual?.texto : nombreFiltro), icono('chevron_down'));
  return h('div.filtros', {}, h('label.buscador', {}, icono('search'), i), b);
}

export const esqueleto = (n = 5) => h('div.esqueleto', { 'aria-label': 'Cargando', role: 'status' }, Array.from({ length: n }, () => h('div', {}, h('i'), h('i'), h('i'))));
export const vacio = (ico, titulo, texto, ...acciones) => h('div.vacio', {}, iconoColor(ico), h('h2', {}, titulo), h('p', {}, texto), acciones.length ? h('div.fila', {}, acciones) : null);
export const nombresEstado = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado', caducado: 'Caducado', eliminado: 'Eliminado' };
export const pastilla = (estado, texto) => h('span.estado', { class: 'e-' + estado }, texto || nombresEstado[estado]);
