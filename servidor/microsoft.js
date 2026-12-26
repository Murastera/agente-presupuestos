// Entrar en Outlook y Microsoft 365. Microsoft no acepta la contraseña por IMAP ni SMTP: la persona entra en su web
// con un código y la app recibe un permiso, que se renueva solo.
import { ajuste, propio } from './datos.js';
import { Fallo } from './servidor-web.js';

const PRUEBAS = process.env.MICROSOFT_PRUEBAS ? JSON.parse(process.env.MICROSOFT_PRUEBAS) : null; // solo para las pruebas automáticas
const WEB = PRUEBAS?.web || 'https://login.microsoftonline.com/common/oauth2/v2.0';
const PERMISOS = 'openid email profile offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send';
const CUENTAS_PERSONALES = '9188040d-6c67-4c5b-b112-36a304b66dad';

// Id. de esta app en Microsoft. Es público, no es una clave. Vacío, la pantalla lo pide una vez.
const PROPIO = '';
export const idApp = () => process.env.MICROSOFT_ID || ajuste('microsoft-id') || PROPIO;
export const idValido = (t) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t);

const ERRORES = {
  authorization_declined: 'Has dicho que no en la página de Microsoft. Empieza otra vez si ha sido sin querer.',
  access_denied: 'Microsoft no ha dado permiso. En una cuenta de empresa puede que tenga que aprobarlo el administrador.',
  expired_token: 'El código ha caducado. Pide otro.',
  bad_verification_code: 'El código ya no vale. Pide otro.',
  unauthorized_client: 'Microsoft no reconoce ese Id. de aplicación, o no admite este tipo de cuenta. Revisa cómo está registrada.',
  invalid_client: 'A la aplicación registrada en Microsoft le falta permitir «flujos de clientes públicos», en Autenticación.',
};
async function hablar(camino, datos) {
  let r, j;
  try {
    r = await fetch(`${WEB}/${camino}`, { method: 'POST', body: new URLSearchParams(datos), signal: AbortSignal.timeout(20000) });
    j = await r.json();
  } catch { throw new Fallo('No hay conexión con Microsoft. Vuelve a intentarlo.', { estado: 502, codigo: 'microsoft-red' }); }
  if (r.ok) return j;
  if (['authorization_pending', 'slow_down'].includes(j.error)) return { esperando: true };
  console.error('Microsoft:', j.error, (j.error_codes || []).join());
  throw Object.assign(new Fallo(ERRORES[j.error] || 'Microsoft no ha dejado entrar. Vuelve a intentarlo.', { codigo: 'microsoft' }), { motivo: j.error });
}

export async function pedirCodigo(id) {
  const r = await hablar('devicecode', { client_id: id, scope: PERMISOS });
  return { secreto: r.device_code, codigo: r.user_code, web: r.verification_uri, cada: r.interval || 5 };
}

/** Pregunta si la persona ya ha entrado. Devuelve null mientras no, y la cuenta cuando sí. */
export async function canjear(id, secreto) {
  const r = await hablar('token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: id, device_code: secreto });
  if (r.esperando) return null;
  const d = JSON.parse(Buffer.from(String(r.id_token).split('.')[1] || '', 'base64url').toString() || '{}');
  const personal = d.tid === CUENTAS_PERSONALES, usuario = String(d.preferred_username || d.email || '').toLowerCase();
  recordar(r);
  return { token: r.access_token, renovar: r.refresh_token, cuenta: {
    proveedor: 'microsoft', usuario, direccion: String(d.email || usuario).toLowerCase(),
    smtp: PRUEBAS?.smtp || [personal ? 'smtp-mail.outlook.com' : 'smtp.office365.com', 587], imap: PRUEBAS?.imap || ['outlook.office365.com', 993],
  } };
}

const permisos = propio(() => ({ actual: null, enMarcha: null })); // el permiso dura cerca de una hora y solo está en memoria
const recordar = (r) => { permisos().actual = { token: r.access_token, renovar: r.refresh_token, hasta: Date.now() + (r.expires_in - 300) * 1000 }; };

/** Permiso en vigor. Microsoft cambia la llave de renovar en cada uso: la nueva se guarda con `alCambiar`. */
export async function permiso(renovar, alCambiar) {
  const m = permisos(), { actual } = m;
  if (actual?.renovar === renovar && actual.hasta > Date.now()) return actual.token;
  m.enMarcha ??= (async () => {
    try {
      const r = await hablar('token', { grant_type: 'refresh_token', client_id: idApp(), refresh_token: renovar, scope: PERMISOS });
      r.refresh_token ||= renovar;
      recordar(r);
      if (r.refresh_token !== renovar) alCambiar(r.refresh_token);
      return r.access_token;
    } catch (e) {
      if (e.motivo) throw new Fallo('Microsoft pide que entres otra vez. Desconecta el correo en Ajustes y vuelve a conectarlo.', { codigo: 'correo-clave' });
      throw e;
    } finally { m.enMarcha = null; }
  })();
  return m.enMarcha;
}
