// Un servidor web pequeño: rutas, archivos de la pantalla y seguridad.
import { createServer } from 'node:http';
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { createReadStream, statSync, realpathSync } from 'node:fs';
import { join, extname, sep } from 'node:path';
import { espacio, enEspacio, ONLINE } from './datos.js';

/** Un error que se le puede enseñar a la persona. */
export class Fallo extends Error {
  constructor(mensaje, { estado = 400, codigo = null } = {}) { super(mensaje); this.estado = estado; this.codigo = codigo; }
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const MEGAS = Number(process.env.MAXIMO_MB || 25), MAXIMO = MEGAS * 1024 * 1024;
const rutas = [];
const carpetasWeb = []; // [prefijo, carpeta]

export function ruta(metodo, camino, fn) {
  const nombres = [];
  const patron = new RegExp('^' + camino.replace(/:(\w+)/g, (_, n) => (nombres.push(n), '(\\d+)')) + '$');
  rutas.push({ metodo, patron, nombres, fn });
}
export const servirCarpeta = (prefijo, carpeta) => carpetasWeb.unshift([prefijo, realpathSync(carpeta)]);

/** La versión online dice aquí de quién es cada petición. */
let deQuien = null;
export const porVisitante = (fn) => { deQuien = fn; };

/** Respuesta que no es JSON: un PDF, un Excel… */
export class Archivo {
  constructor(datos, tipo, nombre = null, enLinea = false) { Object.assign(this, { datos, tipo, nombre, enLinea }); }
}

// --- Entrada con contraseña (solo si se define CLAVE_ACCESO, obligatoria en un servidor) ---
const CLAVE = process.env.CLAVE_ACCESO || '';
const DIAS = 30;
const firma = (t) => createHmac('sha256', espacio().llave).update(t + '|' + CLAVE).digest('hex');
const iguales = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
function dentro(req) {
  if (!CLAVE) return true;
  const m = /(?:^|; )sesion=(\d+)\.([0-9a-f]{64})/.exec(req.headers.cookie || '');
  return Boolean(m && Number(m[1]) > Date.now() && iguales(m[2], firma(m[1])));
}
let intentos = []; // ponytail: freno común para todos; por persona si algún día hay varias
ruta('POST', '/api/entrar', ({ cuerpo, req, res }) => {
  intentos = intentos.filter((t) => t > Date.now() - 60000);
  if (intentos.length >= 8) throw new Fallo('Demasiados intentos. Prueba dentro de un minuto.', { estado: 429 });
  if (!CLAVE || !iguales(String(cuerpo?.clave || ''), CLAVE)) { intentos.push(Date.now()); throw new Fallo('La contraseña no es correcta.', { estado: 401 }); }
  const caduca = String(Date.now() + DIAS * 864e5);
  const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sesion=${caduca}.${firma(caduca)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DIAS * 86400}${seguro}`);
  return { bien: true };
});
ruta('POST', '/api/salir', ({ res }) => { res.setHeader('Set-Cookie', 'sesion=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'); return { bien: true }; });

function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    const trozos = []; let n = 0;
    req.on('data', (t) => {
      n += t.length;
      if (n > MAXIMO) { mal(new Fallo(`El archivo pesa más de ${MEGAS} MB.`, { estado: 413 })); req.pause(); } else trozos.push(t);
    });
    req.on('end', () => ok(Buffer.concat(trozos)));
    req.on('error', mal);
  });
}

function responder(res, estado, objeto) {
  if (res.headersSent) return;
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(objeto));
}

function servirArchivo(req, res, camino) {
  for (const [prefijo, carpeta] of carpetasWeb) {
    if (!camino.startsWith(prefijo)) continue;
    try {
      const resto = camino.slice(prefijo.length) || 'index.html';
      const f = realpathSync(join(carpeta, resto));
      if (!f.startsWith(carpeta + sep) || f.slice(carpeta.length).includes(sep + '.')) break; // ni fuera de la carpeta ni archivos ocultos
      const info = statSync(f);
      if (!info.isFile()) break;
      const etiqueta = `"${info.size}-${Math.trunc(info.mtimeMs)}"`;
      const cabeceras = { 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etiqueta };
      if (req.headers['if-none-match'] === etiqueta) { res.writeHead(304, cabeceras); return res.end(); }
      res.writeHead(200, { ...cabeceras, 'Content-Length': info.size });
      return req.method === 'HEAD' ? res.end() : createReadStream(f).pipe(res);
    } catch { /* no existe: sigue */ }
  }
  responder(res, 404, { error: 'No existe.' });
}

export function arrancar({ puerto, direccion }) {
  const servidor = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; font-src 'self' data: blob:; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const host = String(req.headers.host || '');
      const url = new URL(req.url, 'http://app');
      const camino = decodeURIComponent(url.pathname);
      // En el ordenador solo se entra por localhost: una web ajena no puede hacerse pasar por la app.
      if (ONLINE ? host !== process.env.DOMINIO : !CLAVE && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) throw new Fallo('Dirección no permitida.', { estado: 403 });
      if (!camino.startsWith('/api/')) return servirArchivo(req, res, camino);
      if (req.method !== 'GET') {
        const origen = req.headers.origin;
        if (req.headers['x-app'] !== '1' || (origen && new URL(origen).host !== host)) throw new Fallo('Petición no permitida.', { estado: 403 });
      }
      if (camino === '/api/salud') return responder(res, 200, { bien: true });
      if (camino !== '/api/entrar' && !dentro(req)) throw new Fallo('Hace falta la contraseña.', { estado: 401, codigo: 'entrar' });
      if (ONLINE && !deQuien) throw new Error('Falta el módulo online.');
      const suyo = deQuien ? deQuien({ req, res, camino }) : espacio();
      for (const r of rutas) {
        const m = r.metodo === req.method && r.patron.exec(camino);
        if (!m) continue;
        const params = Object.fromEntries(r.nombres.map((n, i) => [n, Number(m[i + 1])]));
        let cuerpo = null;
        if (req.method !== 'GET') {
          cuerpo = await leerCuerpo(req);
          if ((req.headers['content-type'] || '').startsWith('application/json')) {
            try { cuerpo = cuerpo.length ? JSON.parse(cuerpo.toString('utf8')) : {}; } catch { throw new Fallo('Los datos no se entienden.'); }
          }
        }
        const salida = await enEspacio(suyo, () => r.fn({ params, consulta: url.searchParams, cuerpo, req, res }));
        if (salida instanceof Archivo) {
          const nombre = salida.nombre && encodeURIComponent(salida.nombre);
          res.writeHead(200, { 'Content-Type': salida.tipo, 'Cache-Control': 'no-store', 'Content-Length': salida.datos.length,
            ...(nombre && { 'Content-Disposition': `${salida.enLinea ? 'inline' : 'attachment'}; filename="${salida.nombre.replace(/[^\w.-]+/g, '-')}"; filename*=UTF-8''${nombre}` }) });
          return res.end(salida.datos);
        }
        return responder(res, 200, salida ?? { bien: true });
      }
      throw new Fallo('No existe.', { estado: 404 });
    } catch (e) {
      if (e instanceof Fallo) return responder(res, e.estado, { error: e.message, codigo: e.codigo });
      if (e instanceof URIError || e?.code === 'ERR_INVALID_URL') return responder(res, 400, { error: 'Dirección no válida.' });
      console.error('Error interno:', e?.code || '', e?.stack || e);
      responder(res, 500, { error: 'Algo ha fallado en la app. Vuelve a intentarlo.' });
    }
  });
  return new Promise((ok, mal) => {
    servidor.once('error', mal);
    servidor.listen(puerto, direccion, () => ok(servidor));
  });
}
