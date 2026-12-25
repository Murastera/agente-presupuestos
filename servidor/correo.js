// El correo de la empresa: conectar, probar y enviar.
import { Readable } from 'node:stream';
import nodemailer from 'nodemailer';
import { ajuste, guardarAjuste, secreto, guardarSecreto } from './datos.js';
import { Fallo } from './servidor-web.js';

export const BUZONES = {
  gmail: { nombre: 'Gmail', smtp: ['smtp.gmail.com', 465], imap: ['imap.gmail.com', 993] },
  hostinger: { nombre: 'Hostinger', smtp: ['smtp.hostinger.com', 465], imap: ['imap.hostinger.com', 993] },
  icloud: { nombre: 'iCloud', smtp: ['smtp.mail.me.com', 587], imap: ['imap.mail.me.com', 993] },
  yahoo: { nombre: 'Yahoo', smtp: ['smtp.mail.yahoo.com', 465], imap: ['imap.mail.yahoo.com', 993] },
};
export const correoValido = (t) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(t);

const comprobaciones = []; // lo que añaden las ampliaciones: probar también la entrada del correo
export const alConectar = (fn) => comprobaciones.push(fn);

const transporte = (c, clave) => nodemailer.createTransport({
  host: c.smtp[0], port: c.smtp[1], secure: c.smtp[1] === 465, requireTLS: c.smtp[1] !== 465,
  auth: { user: c.direccion, pass: clave }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000,
});

export function traducirCorreo(e, servidor) {
  if (e instanceof Fallo) return e;
  if (e.code === 'EAUTH' || e.responseCode === 535) return new Fallo('El correo no acepta esa contraseña. En Gmail, iCloud y Yahoo hace falta una «contraseña de aplicación», no la de siempre.', { codigo: 'correo-clave' });
  if (['EDNS', 'ENOTFOUND', 'EAI_AGAIN'].includes(e.code)) return new Fallo(`No se encuentra el servidor ${servidor}. Revisa cómo está escrito.`, { codigo: 'correo-servidor' });
  return new Fallo(`El servidor ${servidor} no responde. Revisa el nombre, el puerto y tu conexión.`, { codigo: 'correo-servidor' });
}

export function estadoCorreo() {
  const c = ajuste('correo');
  return c && secreto('correo') ? c : null;
}
/** Para las ampliaciones: los datos con la contraseña. Nunca salen hacia la pantalla. */
export const credenciales = () => (estadoCorreo() ? { ...estadoCorreo(), clave: secreto('correo') } : null);

export async function conectarCorreo(d) {
  const direccion = String(d.direccion || '').trim().toLowerCase();
  if (!correoValido(direccion)) throw new Fallo('Esa dirección de correo no está completa.', { codigo: 'direccion' });
  if (/@(outlook|hotmail|live|msn)\./.test(direccion)) throw new Fallo('Outlook y Hotmail ya no dejan entrar con contraseña a otras apps. Usa Gmail, iCloud, Yahoo o el correo de tu dominio.', { codigo: 'direccion' });
  const fijo = BUZONES[d.proveedor];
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
  const t = transporte(c, clave);
  try { await t.verify(); } catch (e) { console.error('Correo: no conecta', e.code); throw traducirCorreo(e, c.smtp[0]); } finally { t.close(); }
  for (const probar of comprobaciones) await probar({ ...c, clave });
  guardarSecreto('correo', clave);
  guardarAjuste('correo', c);
  return c;
}
export function desconectarCorreo() { guardarSecreto('correo', null); guardarAjuste('correo', null); }

/** Envía. Devuelve {estado, error}: 'enviado', 'fallo' o 'sin_confirmar' (se cortó cuando ya se había mandado). */
export async function enviarCorreo({ nombre, para, asunto, texto, adjunto, id }) {
  const c = credenciales();
  if (!c) return { estado: 'fallo', error: 'El correo no está conectado.' };
  const t = transporte(c, c.clave);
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
    return { estado: 'fallo', error: traducirCorreo(e, c.smtp[0]).message };
  } finally { t.close(); }
}
