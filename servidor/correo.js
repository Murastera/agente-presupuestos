// El correo de la empresa: conectar, probar y enviar.
import { Readable } from 'node:stream';
import nodemailer from 'nodemailer';
import { ajuste, guardarAjuste, secreto, guardarSecreto, propio, ONLINE } from './datos.js';
import { Fallo } from './servidor-web.js';
import * as microsoft from './microsoft.js';

export const BUZONES = {
  gmail: { nombre: 'Gmail', smtp: ['smtp.gmail.com', 465], imap: ['imap.gmail.com', 993] },
  hostinger: { nombre: 'Hostinger', smtp: ['smtp.hostinger.com', 465], imap: ['imap.hostinger.com', 993] },
  icloud: { nombre: 'iCloud', smtp: ['smtp.mail.me.com', 587], imap: ['imap.mail.me.com', 993] },
  yahoo: { nombre: 'Yahoo', smtp: ['smtp.mail.yahoo.com', 465], imap: ['imap.mail.yahoo.com', 993] },
};
export const PROVEEDORES_CORREO = [['gmail', 'Gmail'], ['microsoft', 'Outlook o Microsoft 365'], ...Object.entries(BUZONES).slice(1).map(([id, b]) => [id, b.nombre]), ...(ONLINE ? [] : [['otro', 'Otro']])];
export const correoValido = (t) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(t);

const comprobaciones = []; // lo que añaden las ampliaciones: probar también la entrada del correo
export const alConectar = (fn) => comprobaciones.push(fn);

/** `c` lleva la contraseña en `clave` o, con Microsoft, el permiso en `token`. */
function transporte(c) {
  const t = nodemailer.createTransport({
    host: c.smtp[0], port: c.smtp[1], secure: c.smtp[1] === 465, requireTLS: c.smtp[1] !== 465,
    auth: c.token ? { type: 'OAuth2', user: c.usuario, accessToken: c.token } : { user: c.direccion, pass: c.clave }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000,
  });
  if (c.token) t.set('oauth2_provision_cb', (_, renovar, listo) => listo(null, c.token)); // así llega el motivo del rechazo, no uno de la librería
  return t;
}

export function traducirCorreo(e, c) {
  const servidor = c.smtp[0];
  if (e instanceof Fallo) return e;
  if (e.code === 'EAUTH' || e.responseCode === 535) return c.token ? new Fallo('Microsoft no deja enviar desde esta cuenta por SMTP. En una cuenta de empresa lo activa el administrador: Usuarios, Correo, «SMTP autenticado».', { codigo: 'correo-smtp' })
    : /\.(outlook|office365)\.com$/i.test(servidor) ? new Fallo('Microsoft no acepta la contraseña aquí. Elige «Outlook o Microsoft 365» y entra con tu cuenta.', { codigo: 'correo-clave' })
    : new Fallo('El correo no acepta esa contraseña. En Gmail, iCloud y Yahoo hace falta una «contraseña de aplicación», no la de siempre.', { codigo: 'correo-clave' });
  if (['EDNS', 'ENOTFOUND', 'EAI_AGAIN'].includes(e.code)) return new Fallo(`No se encuentra el servidor ${servidor}. Revisa cómo está escrito.`, { codigo: 'correo-servidor' });
  return new Fallo(`El servidor ${servidor} no responde. Revisa el nombre, el puerto y tu conexión.`, { codigo: 'correo-servidor' });
}

export function estadoCorreo() {
  const c = ajuste('correo');
  return c && secreto('correo') ? c : null;
}
/** Para las ampliaciones: los datos con la contraseña. Nunca salen hacia la pantalla. */
export async function credenciales() {
  const c = estadoCorreo();
  if (!c) return null;
  const guardado = secreto('correo');
  if (c.proveedor !== 'microsoft') return { ...c, clave: guardado };
  return { ...c, token: await microsoft.permiso(guardado, (nuevo) => { if (secreto('correo') === guardado) guardarSecreto('correo', nuevo); }) };
}

/** Prueba a entrar para enviar y para leer. Solo se guarda si las dos cosas van. */
async function probarYGuardar(c, acceso, secretoNuevo) {
  const t = transporte({ ...c, ...acceso });
  try { await t.verify(); } catch (e) { console.error('Correo: no conecta', e.code, e.responseCode || ''); throw traducirCorreo(e, { ...c, ...acceso }); } finally { t.close(); }
  for (const probar of comprobaciones) await probar({ ...c, ...acceso });
  guardarSecreto('correo', secretoNuevo);
  guardarAjuste('correo', c);
}

// ---------- Outlook y Microsoft 365: se entra en su web con un código ----------
const medias = propio(() => ({ entrada: null })); // la que está a medias
export async function empezarMicrosoft(id) {
  id = String(id || '').trim() || microsoft.idApp();
  if (!microsoft.idValido(id)) throw new Fallo('Ese Id. no está completo. Son 36 letras y números, con guiones.', { codigo: 'microsoft-id' });
  const { secreto: codigo, ...ver } = await microsoft.pedirCodigo(id);
  medias().entrada = { id, codigo, cuenta: null };
  return ver;
}
/** Devuelve true cuando la cuenta queda conectada. Si la prueba falla, se puede repetir sin entrar otra vez. */
export async function seguirMicrosoft() {
  const m = medias(), mia = m.entrada;
  if (!mia) throw new Fallo('El código ya no vale. Pide otro.', { codigo: 'microsoft' });
  try { mia.cuenta ??= await microsoft.canjear(mia.id, mia.codigo); } catch (e) { if (e.motivo) m.entrada = null; throw e; }
  if (!mia.cuenta) return false;
  const { cuenta, token, renovar } = mia.cuenta;
  if (!correoValido(cuenta.direccion) || !renovar) { m.entrada = null; throw new Fallo('Esa cuenta de Microsoft no tiene un correo que se pueda usar.', { codigo: 'microsoft' }); }
  await probarYGuardar(cuenta, { token }, renovar);
  if (mia.id !== microsoft.idApp()) guardarAjuste('microsoft-id', mia.id);
  m.entrada = null;
  return true;
}

export async function conectarCorreo(d) {
  const direccion = String(d.direccion || '').trim().toLowerCase();
  if (!correoValido(direccion)) throw new Fallo('Esa dirección de correo no está completa.', { codigo: 'direccion' });
  if (d.proveedor === 'microsoft') throw new Fallo('Con Microsoft se entra desde su página, sin contraseña.', { codigo: 'direccion' });
  const fijo = Object.hasOwn(BUZONES, d.proveedor) ? BUZONES[d.proveedor] : null;
  // Online no se conecta a cualquier servidor: serviría para mirar la red desde aquí.
  if (ONLINE && !fijo) throw new Fallo('En la versión online solo se conectan los correos de la lista. Instalada en tu ordenador, cualquiera.', { codigo: 'direccion' });
  const servidor = (par, nombre) => {
    const [host, puerto] = [String(par?.[0] || '').trim(), Number(par?.[1])];
    if (!/^[a-z0-9.-]+$/i.test(host) || !Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new Fallo(`Falta el servidor de ${nombre} o su puerto.`, { codigo: 'servidor' });
    return [host, puerto];
  };
  const c = { proveedor: fijo ? d.proveedor : 'otro', direccion, smtp: fijo?.smtp || servidor(d.smtp, 'salida'), imap: fijo?.imap || servidor(d.imap, 'entrada') };
  // Las contraseñas de aplicación se enseñan con espacios y se usan sin ellos.
  let clave = String(d.clave || '');
  if (['gmail', 'yahoo', 'icloud'].includes(c.proveedor)) clave = clave.replace(/\s/g, '');
  if (!clave) throw new Fallo('Falta la contraseña.', { codigo: 'clave' });
  await probarYGuardar(c, { clave }, clave);
  return c;
}
export function desconectarCorreo() { guardarSecreto('correo', null); guardarAjuste('correo', null); }

/** Envía. Devuelve {estado, error}: 'enviado', 'fallo' o 'sin_confirmar' (se cortó cuando ya se había mandado). */
export async function enviarCorreo({ nombre, para, asunto, texto, adjunto, id }) {
  let c;
  try { c = await credenciales(); } catch (e) { return { estado: 'fallo', error: e instanceof Fallo ? e.message : 'No se ha podido entrar en el correo.' }; }
  if (!c) return { estado: 'fallo', error: 'El correo no está conectado.' };
  const t = transporte(c);
  // El adjunto se lee cuando ya se ha entrado en el buzón. Un corte a partir de ahí deja la duda de si ha salido.
  let saliendo = false;
  const contenido = Readable.from((function* () { saliendo = true; yield adjunto.content; })());
  try {
    await t.sendMail({
      from: { name: nombre || c.direccion, address: c.direccion }, to: para, subject: asunto, text: texto,
      messageId: `<${id}@${c.direccion.split('@')[1]}>`, attachments: [{ ...adjunto, content: contenido }],
    });
    return { estado: 'enviado', error: null };
  } catch (e) {
    console.error('Correo: no enviado', e.code, e.responseCode || '');
    if (saliendo && !e.responseCode) return { estado: 'sin_confirmar', error: 'La conexión se cortó al final. Mira en tu correo, en Enviados, si ha salido.' };
    if (e.code === 'EENVELOPE' || (e.responseCode >= 550 && e.responseCode < 560)) return { estado: 'fallo', error: 'El servidor ha rechazado esa dirección. Revisa cómo está escrita.' };
    return { estado: 'fallo', error: traducirCorreo(e, c).message };
  } finally { t.close(); }
}
