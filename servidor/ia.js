// La única puerta hacia la IA. Tres proveedores, el mismo contrato: texto (y documentos) dentro, un objeto con el esquema pedido fuera.
import Anthropic from '@anthropic-ai/sdk';
import { ajuste, guardarAjuste, secreto, guardarSecreto } from './datos.js';
import { Fallo } from './servidor-web.js';

const PRUEBAS = process.env.IA_URL_PRUEBAS; // solo para las pruebas automáticas
// `modelo` prepara los presupuestos. `lectura` copia los datos de las facturas: es trabajo sencillo y repetido, y le basta uno barato.
export const PROVEEDORES = {
  gemini: { nombre: 'Gemini', modelo: 'gemini-3.8-flash', lectura: 'gemini-3.8-flash', url: PRUEBAS || 'https://generativelanguage.googleapis.com' },
  claude: { nombre: 'Claude', modelo: 'claude-opus-5-6', lectura: 'claude-haiku-5-5', url: PRUEBAS || 'https://api.anthropic.com' },
  openai: { nombre: 'ChatGPT', modelo: 'gpt-6.2-sol', lectura: 'gpt-6-luna', url: PRUEBAS || 'https://api.openai.com' },
};
const LIMITE = 120000;

const adivinar = (clave) => (clave.startsWith('sk-ant-') ? 'claude' : clave.startsWith('sk-') ? 'openai' : 'gemini');

const MENSAJES = {
  clave: 'La clave de la IA no vale o se ha borrado. Pega una nueva en Ajustes.',
  saldo: 'La cuenta de la IA no tiene saldo. Se recarga en la web del proveedor.',
  limite: 'La IA ha llegado a su límite de uso por ahora. Prueba dentro de un minuto.',
  modelo: 'El modelo elegido ya no existe. Cámbialo en Ajustes, en «Modelo».',
  ocupado: 'La IA está saturada en este momento. Prueba otra vez en un minuto.',
  red: 'No hay conexión con la IA. Revisa internet y vuelve a intentarlo.',
  tarda: 'La IA ha tardado demasiado. Vuelve a intentarlo.',
  rechazo: 'La IA no ha querido responder a este texto. Prueba a escribirlo de otra forma.',
  formato: 'La IA ha contestado algo que no se entiende. Vuelve a intentarlo.',
  grande: 'El documento es demasiado grande para la IA.',
};
const falloIA = (codigo) => new Fallo(MENSAJES[codigo], { estado: 502, codigo: 'ia-' + codigo });
const porEstado = (s, tipo = '') =>
  s === 401 || s === 403 ? 'clave' : s === 402 || tipo === 'insufficient_quota' ? 'saldo' : s === 404 ? 'modelo' : s === 413 ? 'grande' : s === 429 ? 'limite' : s >= 500 ? 'ocupado' : 'formato';

async function llamar(url, cabeceras, cuerpo, intento = 0) {
  let r;
  try {
    r = await fetch(url, { method: cuerpo ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo), signal: AbortSignal.timeout(LIMITE) });
  } catch (e) { throw falloIA(e.name === 'TimeoutError' ? 'tarda' : 'red'); }
  if (r.ok) { try { return await r.json(); } catch { throw falloIA('formato'); } }
  const error = (await r.json().catch(() => ({})))?.error || {};
  // Gemini contesta 400 a una clave que no existe
  const claveMala = r.status === 400 && (error.details || []).some?.((d) => d.reason === 'API_KEY_INVALID');
  const codigo = claveMala ? 'clave' : porEstado(r.status, error.code || error.type);
  if ((codigo === 'ocupado' || codigo === 'limite') && intento < 2) {
    const espera = Number(r.headers.get('retry-after')) || 2 ** (intento + 1);
    await new Promise((ok) => setTimeout(ok, Math.min(espera, 20) * 1000));
    return llamar(url, cabeceras, cuerpo, intento + 1);
  }
  console.error(`IA: respuesta ${r.status} ${typeof error.code === 'string' ? error.code : error.status || error.type || ''}`);
  throw falloIA(codigo);
}

function clienteClaude(clave) {
  return new Anthropic({ apiKey: clave, baseURL: PROVEEDORES.claude.url, timeout: LIMITE, maxRetries: 2 });
}
function falloClaude(e) {
  if (e instanceof Fallo) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError) return falloIA('tarda');
  if (e instanceof Anthropic.APIConnectionError) return falloIA('red');
  if (e instanceof Anthropic.APIError) { console.error('IA: respuesta', e.status); return falloIA(porEstado(e.status, e.type === 'billing_error' ? 'insufficient_quota' : '')); }
  return falloIA('formato');
}

const ADAPTADORES = {
  claude: {
    async probar(clave, modelo) { try { await clienteClaude(clave).models.retrieve(modelo); } catch (e) { throw falloClaude(e); } },
    async pedir(clave, modelo, { sistema, partes, esquema }) {
      const contenido = partes.map((p) => p.texto !== undefined ? { type: 'text', text: p.texto }
        : { type: p.mime === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: p.mime, data: p.datos.toString('base64') } });
      let r;
      try {
        r = await clienteClaude(clave).beta.messages.create({
          model: modelo, max_tokens: 16000, system: sistema, messages: [{ role: 'user', content: contenido }],
          output_config: { effort: /haiku/.test(modelo) ? 'medium' : 'low', format: { type: 'json_schema', schema: esquema } },
          ...(!/haiku/.test(modelo) && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }), // si un filtro rechaza el texto por error, responde otro Claude. Haiku no lo tiene
        });
      } catch (e) { throw falloClaude(e); }
      if (r.stop_reason === 'refusal') throw falloIA('rechazo');
      if (r.stop_reason !== 'end_turn') throw falloIA('formato');
      return r.content.filter((b) => b.type === 'text').at(-1)?.text;
    },
  },
  openai: {
    probar: (clave, modelo) => llamar(`${PROVEEDORES.openai.url}/v1/models/${encodeURIComponent(modelo)}`, { Authorization: 'Bearer ' + clave }),
    async pedir(clave, modelo, { sistema, partes, esquema, nombre }) {
      const contenido = partes.map((p) => {
        if (p.texto !== undefined) return { type: 'input_text', text: p.texto };
        const datos = `data:${p.mime};base64,${p.datos.toString('base64')}`;
        return p.mime === 'application/pdf' ? { type: 'input_file', filename: 'documento.pdf', file_data: datos } : { type: 'input_image', image_url: datos };
      });
      const r = await llamar(PROVEEDORES.openai.url + '/v1/responses', { Authorization: 'Bearer ' + clave }, {
        model: modelo, store: false, input: [{ role: 'system', content: sistema }, { role: 'user', content: contenido }],
        text: { format: { type: 'json_schema', name: nombre, schema: esquema, strict: true } },
      });
      const trozos = (r.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content || []);
      if (trozos.some((t) => t.type === 'refusal')) throw falloIA('rechazo');
      if (r.status !== 'completed') throw falloIA('formato');
      return trozos.filter((t) => t.type === 'output_text').map((t) => t.text).join('');
    },
  },
  gemini: {
    probar: (clave, modelo) => llamar(`${PROVEEDORES.gemini.url}/v1beta/models/${encodeURIComponent(modelo)}`, { 'x-goog-api-key': clave }),
    async pedir(clave, modelo, { sistema, partes, esquema }) {
      const r = await llamar(PROVEEDORES.gemini.url + '/v1beta/interactions', { 'x-goog-api-key': clave, 'Api-Revision': '2026-05-20' }, {
        model: modelo, store: false, system_instruction: sistema,
        input: partes.map((p) => p.texto !== undefined ? { type: 'text', text: p.texto }
          : { type: p.mime === 'application/pdf' ? 'document' : 'image', mime_type: p.mime, data: p.datos.toString('base64') }),
        response_format: { type: 'text', mime_type: 'application/json', schema: esquema },
      });
      if (r.status !== 'completed') throw falloIA('formato');
      const salida = (r.steps || []).filter((s) => s.type === 'model_output').at(-1);
      return (salida?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    },
  },
};

export function estadoIA() {
  const a = ajuste('ia');
  return a && secreto('ia') ? { proveedor: a.proveedor, nombre: PROVEEDORES[a.proveedor].nombre, modelo: a.modelo, lectura: a.lectura || PROVEEDORES[a.proveedor].lectura } : null;
}

/** Sin clave nueva, cambia solo los modelos que lleguen en `d` y deja los demás. */
export async function conectarIA(clave, d = {}) {
  clave = String(clave || '').trim();
  const antes = clave ? null : estadoIA();
  if (antes) clave = secreto('ia');
  if (!clave) throw new Fallo('Falta pegar la clave.');
  if (/[^\x21-\x7e]/.test(clave)) throw new Fallo('La clave tiene espacios o letras raras. Cópiala otra vez entera.');
  const proveedor = adivinar(clave);
  const elegir = (k) => String(d[k] ?? antes?.[k] ?? '').trim() || PROVEEDORES[proveedor][k];
  const modelo = elegir('modelo'), lectura = elegir('lectura');
  if (![modelo, lectura].every((m) => /^[\w.:-]{2,80}$/.test(m))) throw new Fallo('El nombre del modelo no es válido.');
  try { for (const m of new Set([modelo, lectura])) await ADAPTADORES[proveedor].probar(clave, m); } catch (e) {
    if (e.codigo === 'ia-clave') throw new Fallo(`${PROVEEDORES[proveedor].nombre} dice que esta clave no vale. Cópiala otra vez entera, sin espacios.`, { codigo: 'ia-clave' });
    throw e;
  }
  guardarSecreto('ia', clave);
  guardarAjuste('ia', { proveedor, modelo, lectura });
  return estadoIA();
}
export function desconectarIA() { guardarSecreto('ia', null); guardarAjuste('ia', null); }

/** Pide algo a la IA y devuelve el objeto. Cada `parte` es {texto} o {mime, datos}. Con `leer` se usa el modelo barato. */
export async function pedirIA(peticion) {
  const estado = estadoIA();
  if (!estado) throw new Fallo('Falta conectar la IA.', { estado: 409, codigo: 'ia-sin-conectar' });
  const texto = await ADAPTADORES[estado.proveedor].pedir(secreto('ia'), peticion.leer ? estado.lectura : estado.modelo, peticion);
  try {
    const o = JSON.parse(texto);
    if (o && typeof o === 'object') return o;
  } catch { /* cae abajo */ }
  throw falloIA('formato');
}
