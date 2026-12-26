// Ajustes, y los paneles para conectar la IA y el correo (se abren también donde hacen falta).
import { h, api, boton, botonIcono, entrada, selector, campoNumero, trabajando, aviso, fallo, dialogo, iconoColor, icono, descargar } from './piezas.js';
import { app, pintarMarca } from './app.js';

const enlace = (url, texto) => h('a.enlace', { href: url, target: '_blank', rel: 'noopener' }, texto, icono('open'));
const poner = (e) => { app.estado = e; };

// ---------- IA ----------
const SITIOS = [['Gemini', 'Tiene uso gratis con límites', 'https://aistudio.google.com/apikey'], ['Claude', 'De pago por uso', 'https://platform.claude.com/settings/keys'], ['ChatGPT', 'De pago por uso', 'https://platform.openai.com/api-keys']];
export function panelIA(alConectar) {
  const caja = h('div.panel-conexion');
  const pintar = () => {
    const ia = app.estado.ia;
    if (ia && !alConectar) {
      const c = entrada('Modelo', { valor: ia.modelo, ayuda: 'No hace falta tocarlo. Vacío, vuelve al recomendado.', alSalir: async (v) => { try { poner(await api('PUT', 'ia', { modelo: v })); c.campo.value = app.estado.ia.modelo; aviso('Modelo cambiado'); } catch (e) { c.error(e.message); } } });
      caja.replaceChildren(h('p.conectado', {}, icono('checkmark_circle'), `Conectada con ${ia.nombre}`), c, h('div.fila', {}, boton('Desconectar', { onclick: async () => { try { poner(await api('DELETE', 'ia')); pintar(); aviso('IA desconectada'); } catch (e) { fallo(e); } } })));
      return;
    }
    const clave = entrada('Clave de la IA', { tipo: 'password', autocomplete: 'off', vacio: 'Pega aquí la clave', ayuda: app.estado.online ? 'Se guarda cifrada y se borra con la prueba. Cada uso va a tu cuenta.' : 'Se guarda cifrada en este ordenador o servidor. Cada uso va a tu cuenta.' });
    const b = boton('Conectar IA', { clase: 'principal', type: 'submit' });
    caja.replaceChildren(
      h('p', {}, 'La app trabaja con tu propia cuenta de IA. Elige una, crea una clave y pégala.'),
      h('ul.sitios', {}, SITIOS.map(([n, t, u]) => h('li', {}, h('div', {}, h('strong', {}, n), h('span', {}, t)), enlace(u, 'Crear clave')))),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        if (!clave.campo.value.trim()) return clave.error('Falta pegar la clave.');
        await trabajando(b, 'Comprobando', async () => { try { poner(await api('PUT', 'ia', { clave: clave.campo.value })); aviso(`${app.estado.ia.nombre} conectada`); alConectar ? alConectar() : pintar(); } catch (x) { clave.error(x.message); } });
      } }, clave, h('div.fila', {}, b)));
  };
  pintar();
  return caja;
}

// ---------- Correo ----------
const AYUDAS = {
  gmail: ['Google da una contraseña de 16 letras solo para esta app. Antes hay que tener la verificación en dos pasos.', 'https://myaccount.google.com/apppasswords'],
  icloud: ['Apple da una contraseña específica para apps, en «Inicio de sesión y seguridad».', 'https://account.apple.com'],
  yahoo: ['Yahoo da una contraseña de aplicación, en «Seguridad de la cuenta».', 'https://login.yahoo.com/account/security'],
  hostinger: ['La contraseña de ese buzón, la misma que en el correo web de Hostinger.'],
  microsoft: ['Entras en la página de Microsoft con tu cuenta de siempre. La app no ve tu contraseña.'],
  otro: ['Los servidores los da tu proveedor de correo.'],
};
const adivinar = (d) => (/@(gmail|googlemail)\./.test(d) ? 'gmail' : /@(icloud|me|mac)\./.test(d) ? 'icloud' : /@(yahoo|ymail)\./.test(d) ? 'yahoo' : /@(outlook|hotmail|live|msn)\./.test(d) ? 'microsoft' : null);
const GUIA_MICROSOFT = 'https://github.com/Murastera/agente-presupuestos#outlook-y-microsoft-365';
/** El código, el enlace a Microsoft y la espera hasta que la persona ha entrado. */
async function entrarMicrosoft(caja, id, alEntrar, volver) {
  const { codigo, web, cada } = await api('POST', 'correo/microsoft', { id });
  const estado = h('div.espera-microsoft', { role: 'status' }), copiar = () => navigator.clipboard?.writeText(codigo).then(() => aviso('Código copiado'), () => {});
  const abrir = h('a.btn.principal', { href: web, target: '_blank', rel: 'noopener', onclick: copiar }, h('span', {}, navigator.clipboard ? 'Copiar código y abrir Microsoft' : 'Abrir Microsoft'), icono('open'));
  const mirar = async (espera) => {
    estado.replaceChildren(h('i.punto-vivo'), h('span', {}, 'Esperando a que entres en Microsoft'));
    await new Promise((ok) => setTimeout(ok, espera));
    if (!estado.isConnected) return; // se ha cerrado el panel
    try {
      const e = await api('POST', 'correo/microsoft/seguir', {});
      if (!estado.isConnected) return;
      if (e.esperando) return void mirar(cada * 1000);
      poner(e); aviso('Correo conectado'); alEntrar();
    } catch (x) {
      if (!estado.isConnected) return;
      const otro = x.codigo === 'microsoft';
      estado.replaceChildren(h('div.revisar.malo', {}, icono('warning'), h('p', {}, x.message)), boton(otro ? 'Pedir otro código' : 'Comprobar otra vez', { onclick: () => (otro ? entrarMicrosoft(caja, id, alEntrar, volver).catch(fallo) : mirar(0)) }));
    }
  };
  caja.replaceChildren(h('p', {}, 'Pega este código en la página de Microsoft y entra con tu cuenta.'), h('output.codigo', { 'aria-label': 'Código para Microsoft' }, codigo), abrir, estado, h('div.fila', {}, boton('Cancelar', { onclick: volver })));
  abrir.focus();
  mirar(cada * 1000);
}
export function panelCorreo(alConectar) {
  const caja = h('div.panel-conexion');
  const pintar = () => {
    const c = app.estado.correo;
    if (c && !alConectar) {
      caja.replaceChildren(h('p.conectado', {}, icono('checkmark_circle'), `Conectado: ${c.direccion}`), h('div.fila', {}, boton('Desconectar', { onclick: async () => { try { poner(await api('DELETE', 'correo')); pintar(); aviso('Correo desconectado'); } catch (e) { fallo(e); } } })));
      return;
    }
    let proveedor = 'gmail', elegido = false;
    const dir = entrada('Tu correo', { tipo: 'email', autocomplete: 'off', vacio: 'hola@tuempresa.es' });
    const cual = selector(proveedor, app.estado.buzones, (v) => { proveedor = v; elegido = true; ayudar(); }, { nombre: 'Proveedor de correo' });
    const clave = entrada('Contraseña', { tipo: 'password', autocomplete: 'off' });
    const salida = entrada('Servidor de salida (SMTP)', { vacio: 'smtp.ejemplo.es' }), pSalida = entrada('Puerto', { valor: '465', inputmode: 'numeric' }), llega = entrada('Servidor de entrada (IMAP)', { vacio: 'imap.ejemplo.es' }), pLlega = entrada('Puerto', { valor: '993', inputmode: 'numeric' });
    const idMs = entrada('Id. de la aplicación en Microsoft', { autocomplete: 'off', spellcheck: 'false', vacio: '00000000-0000-0000-0000-000000000000', ayuda: 'Solo hace falta la primera vez.' }), pideId = h('div.grupo', {}, idMs, enlace(GUIA_MICROSOFT, 'Cómo conseguirlo'));
    const nota = h('p.nota-ayuda', {}, 'La contraseña se guarda cifrada. La app lee y envía, nunca borra.'), b = boton('Conectar correo', { clase: 'principal', type: 'submit' });
    const servidores = h('div.servidores', {}, salida, pSalida, llega, pLlega), ayuda = h('p.nota-ayuda');
    const ayudar = () => { const [t, u] = AYUDAS[proveedor]; ayuda.replaceChildren(t + ' ', u ? enlace(u, 'Crear contraseña') : ''); servidores.hidden = proveedor !== 'otro'; clave.querySelector('label').textContent = ['gmail', 'icloud', 'yahoo'].includes(proveedor) ? 'Contraseña de aplicación' : 'Contraseña del buzón';
      const ms = proveedor === 'microsoft';
      clave.hidden = ms; dir.hidden = ms && elegido; pideId.hidden = !ms || app.estado.microsoft; nota.textContent = ms ? 'El permiso se guarda cifrado y lo puedes quitar en tu cuenta de Microsoft. La app lee y envía, nunca borra.' : 'La contraseña se guarda cifrada. La app lee y envía, nunca borra.';
      b.querySelector('span').textContent = ms ? 'Entrar con Microsoft' : 'Conectar correo'; };
    dir.campo.addEventListener('input', () => { const a = adivinar(dir.campo.value); if (a && !elegido) { proveedor = a; cual.poner(a); ayudar(); } });
    ayudar();
    caja.replaceChildren(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      await trabajando(b, 'Comprobando', async () => {
        try {
          if (proveedor === 'microsoft') return await entrarMicrosoft(caja, idMs.campo.value, () => (alConectar ? alConectar() : pintar()), pintar);
          poner(await api('PUT', 'correo', { direccion: dir.campo.value, proveedor, clave: clave.campo.value, smtp: [salida.campo.value, pSalida.campo.value], imap: [llega.campo.value, pLlega.campo.value] }));
          aviso('Correo conectado'); alConectar ? alConectar() : pintar();
        } catch (x) { if (proveedor === 'microsoft') return pideId.hidden ? fallo(x) : idMs.error(x.message); ({ direccion: dir, servidor: salida }[x.codigo] || clave).error(x.message); }
      });
    } }, dir, h('div.grupo', {}, h('span.rotulo', {}, 'Proveedor'), cual), ayuda, servidores, clave, pideId, nota, h('div.fila', {}, b)));
  };
  pintar();
  return caja;
}
/** Abre el panel donde haga falta y sigue con lo que se estaba haciendo. */
export const pedirConexion = (que, seguir) => { const d = dialogo({ titulo: que === 'ia' ? 'Conectar la IA' : 'Conectar tu correo', clase: 'media', contenido: h('div.dlg-cuerpo', {}, (que === 'ia' ? panelIA : panelCorreo)(() => { d.cerrar(); seguir?.(); })) }); };

// ---------- Logo ----------
export async function subirLogo(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error(); });
    const e = Math.min(1, 700 / Math.max(img.naturalWidth || 700, img.naturalHeight || 700)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 700) * e)); c.height = Math.max(1, Math.round((img.naturalHeight || 700) * e));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const png = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    poner(await api('PUT', 'logo', png)); aviso('Logo guardado');
  } catch (x) { x.codigo !== undefined ? fallo(x) : aviso('Ese archivo no es una imagen que se pueda usar.', { malo: true }); } finally { URL.revokeObjectURL(url); }
}
// Tiene que estar puesto en la página: suelto, Safari no avisa de que se ha elegido un archivo.
const selectorArchivo = h('input', { type: 'file', hidden: true });
export const elegirArchivo = (tipos, hacer, varios) => {
  selectorArchivo.accept = tipos; selectorArchivo.multiple = Boolean(varios); selectorArchivo.value = '';
  selectorArchivo.onchange = () => { const a = [...selectorArchivo.files]; if (a.length) hacer(varios ? a : a[0]); };
  document.body.append(selectorArchivo); selectorArchivo.click();
};

export const guardarEmpresa = async (d) => { poner(await api('PATCH', 'empresa', d)); pintarMarca(); return app.estado; };
const COLORES = [['#2f54c4', 'Azul'], ['#0b1020', 'Tinta'], ['#0f6b5c', 'Verde'], ['#a3391f', 'Teja'], ['#6b3fa0', 'Violeta'], ['#8a5a00', 'Ocre']];

export function ajustes(caja) {
  const e = app.estado.empresa;
  const guardar = async (d, t = 'Guardado') => { try { await guardarEmpresa(d); aviso(t); } catch (x) { fallo(x); } };
  const dato = (nombre, clave, o = {}) => entrada(nombre, { valor: e[clave] || '', alSalir: (v) => guardar({ [clave]: v }), ...o });
  const cifra = (nombre, clave, defecto, o) => { const c = campoNumero(e[clave] ?? defecto, (v) => guardar({ [clave]: v ?? 0 }), { nombre, clase: 'entrada', ...o }); return h('div.grupo', {}, h('span.rotulo', { 'aria-hidden': 'true' }, nombre), c); };
  const logo = h('div.logo-ajuste');
  const pintarLogo = () => logo.replaceChildren(app.estado.logo ? h('img', { src: '/api/logo?' + app.estado.logo, alt: 'Logo' }) : iconoColor('empresa'), boton(app.estado.logo ? 'Cambiar logo' : 'Subir logo', { ico: 'image_add', onclick: () => elegirArchivo('image/*', async (f) => { await subirLogo(f); pintarLogo(); }) }), app.estado.logo ? botonIcono('delete', 'Quitar el logo', { onclick: async () => { try { poner(await api('DELETE', 'logo')); pintarLogo(); aviso('Logo quitado'); } catch (x) { fallo(x); } } }) : '');
  pintarLogo();
  const colores = h('div.colores', { role: 'radiogroup', 'aria-label': 'Color de los documentos' }, COLORES.map(([c, n]) => { const b = h('button', { type: 'button', role: 'radio', 'aria-label': n, 'aria-checked': String((e.color || '#2f54c4') === c), onclick: () => { colores.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); guardar({ color: c }, 'Color guardado'); } }); b.style.setProperty('--c', c); return b; }));
  const bloque = (ico, titulo, ...x) => h('section.bloque', {}, h('h2', {}, iconoColor(ico), titulo), h('div', {}, x));
  caja.replaceChildren(h('div.pagina', {}, h('header.cabecera', {}, h('h1', {}, 'Ajustes')), h('div.dos-columnas', {}, h('div', {},
    bloque('ia', 'Inteligencia artificial', panelIA()),
    bloque('correo', 'Correo', panelCorreo()),
    bloque('carpeta', 'Copia de seguridad', h('p', {}, 'Un archivo con todos tus datos. Las contraseñas no van dentro.'), h('div.fila', {}, boton('Descargar copia', { ico: 'arrow_download', onclick: () => descargar('copia') }), app.estado.conClave ? boton('Cerrar sesión', { ico: 'sign_out', onclick: () => api('POST', 'salir', {}).then(() => location.reload(), fallo) }) : ''))), h('div', {},
    bloque('empresa', 'Tu empresa', logo, h('div.dos', {}, dato('Nombre', 'nombre'), dato('NIF', 'nif'), dato('Dirección', 'direccion', { tipo: 'area', rows: 2 }), dato('Teléfono', 'telefono', { inputmode: 'tel' }), dato('Correo', 'email'), dato('Web', 'web')), dato('Actividad', 'actividad', { ayuda: 'Ayuda a la IA a poner bien las partidas. Ejemplo: reformas de baños y cocinas.' })),
    bloque('condiciones', 'Presupuestos', h('div.tres', {}, cifra('IVA habitual', 'iva', 2100, { porciento: true, min: 0, max: 10000 }), cifra('Retención IRPF', 'irpf', 0, { porciento: true, min: 0, max: 5000 }), cifra('Días de validez', 'validez', 30, { dec: 0, min: 1, max: 3650, obligatorio: true })), entrada('Condiciones para todos', { tipo: 'area', rows: 4, valor: e.condiciones || '', ayuda: 'Salen al final de cada presupuesto: forma de pago, plazos, garantías.', alSalir: (v) => guardar({ condiciones: v }) }), h('div.grupo', {}, h('span.rotulo', {}, 'Color de los documentos'), colores))))));
}
