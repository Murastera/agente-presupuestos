// Arranque de la app.
import { readdirSync, existsSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';
import * as datos from './datos.js';
import * as web from './servidor-web.js';
import * as ia from './ia.js';
import * as correo from './correo.js';
import { idApp } from './microsoft.js';
import * as dinero from '../comun/dinero.js';
import * as exportar from './exportar.js';
import { archivoLogo } from './pdf.js';
import { recuperarEnvios } from './presupuestos.js';

const { ruta, Fallo, Archivo } = web;
const raiz = join(import.meta.dirname, '..');
const direccion = process.env.DIRECCION || '127.0.0.1';
const pedido = process.env.PUERTO || process.env.PORT;
const local = ['127.0.0.1', 'localhost', '::1'].includes(direccion);
if (!local && !datos.ONLINE && (process.env.CLAVE_ACCESO || '').length < 10) {
  console.error('\nEn un servidor hace falta una contraseña de 10 letras o más en CLAVE_ACCESO. Sin ella, cualquiera podría entrar.\n');
  process.exit(1);
}

web.servirCarpeta('/', join(raiz, 'web'));
web.servirCarpeta('/comun/', join(raiz, 'comun')); // la pantalla hace las cuentas con el mismo código

// ---------- Ampliaciones: cada carpeta de «modulos» con un servidor.js ----------
const modulos = [], alArrancar = [recuperarEnvios], carpetaModulos = join(raiz, 'modulos');
for (const m of existsSync(carpetaModulos) ? readdirSync(carpetaModulos).sort() : []) {
  const archivo = join(carpetaModulos, m, 'servidor.js');
  if (!existsSync(archivo)) continue;
  const { default: iniciar } = await import(pathToFileURL(archivo).href);
  const { alArrancar: seguir, ...ficha } = await iniciar({ ...datos, ...web, ia, correo, dinero, exportar, retomar: () => alArrancar.forEach((f) => f()) });
  modulos.push({ id: m, ...ficha });
  if (seguir) alArrancar.push(seguir);
  web.servirCarpeta(`/modulos/${m}/`, join(carpetaModulos, m, 'web'));
}

// ---------- Ajustes ----------
const estado = () => ({ empresa: datos.ajuste('empresa', {}), logo: existsSync(archivoLogo()) ? Math.trunc(statSync(archivoLogo()).mtimeMs) : null, ia: ia.estadoIA(), correo: correo.estadoCorreo(), buzones: correo.PROVEEDORES_CORREO, microsoft: Boolean(idApp()), modulos, conClave: Boolean(process.env.CLAVE_ACCESO), online: datos.ONLINE, hoy: datos.hoy() });
ruta('GET', '/api/estado', estado);
ruta('PATCH', '/api/empresa', ({ cuerpo }) => {
  const e = datos.ajuste('empresa', {});
  for (const k of ['nombre', 'nif', 'direccion', 'telefono', 'email', 'web', 'actividad']) if (cuerpo[k] !== undefined) e[k] = String(cuerpo[k]).trim().slice(0, 300);
  if (cuerpo.condiciones !== undefined) e.condiciones = String(cuerpo.condiciones).trim().slice(0, 5000);
  if (cuerpo.color !== undefined) { if (!/^#[0-9a-f]{6}$/.test(cuerpo.color)) throw new Fallo('Color no válido.'); e.color = cuerpo.color; }
  for (const [k, max] of [['iva', 10000], ['irpf', 5000], ['validez', 3650]]) if (cuerpo[k] !== undefined) { if (!Number.isInteger(cuerpo[k]) || cuerpo[k] < 0 || cuerpo[k] > max) throw new Fallo('Ese número no es válido.'); e[k] = cuerpo[k]; }
  datos.guardarAjuste('empresa', e);
  return estado();
});
ruta('GET', '/api/logo', () => { if (!existsSync(archivoLogo())) throw new Fallo('Sin logo.', { estado: 404 }); return new Archivo(readFileSync(archivoLogo()), 'image/png'); });
ruta('PUT', '/api/logo', ({ cuerpo }) => {
  if (!Buffer.isBuffer(cuerpo) || cuerpo.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || cuerpo.length > 3e6) throw new Fallo('El logo no es una imagen válida.');
  writeFileSync(archivoLogo(), cuerpo); return estado();
});
ruta('DELETE', '/api/logo', () => { rmSync(archivoLogo(), { force: true }); return estado(); });
ruta('PUT', '/api/ia', async ({ cuerpo }) => { await ia.conectarIA(cuerpo.clave, cuerpo); return estado(); });
ruta('DELETE', '/api/ia', () => { ia.desconectarIA(); return estado(); });
ruta('PUT', '/api/correo', async ({ cuerpo }) => { await correo.conectarCorreo(cuerpo); return estado(); });
ruta('POST', '/api/correo/microsoft', ({ cuerpo }) => correo.empezarMicrosoft(cuerpo?.id));
ruta('POST', '/api/correo/microsoft/seguir', async () => ((await correo.seguirMicrosoft()) ? estado() : { esperando: true }));
ruta('DELETE', '/api/correo', () => { correo.desconectarCorreo(); return estado(); });

/** Copia de seguridad: la base y los archivos, sin la llave de las contraseñas. */
ruta('GET', '/api/copia', () => {
  const carpeta = datos.carpeta(), temporal = join(carpeta, `copia-${Date.now()}.db`), archivos = {};
  datos.db.prepare('VACUUM INTO ?').run(temporal);
  try { archivos['datos/app.db'] = readFileSync(temporal); } finally { rmSync(temporal, { force: true }); }
  const andar = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const r = join(d, f.name); if (f.isDirectory()) andar(r); else if (!/^(\.|app\.db|copia-)/.test(f.name)) archivos['datos/' + relative(carpeta, r).replaceAll('\\', '/')] = readFileSync(r); } };
  andar(carpeta);
  return new Archivo(Buffer.from(zipSync(archivos, { level: 1 })), 'application/zip', `Copia ${datos.hoy()}.zip`);
});

let url;
const abrir = () => {
  if (!local || process.env.SIN_NAVEGADOR || !process.stdout.isTTY) return;
  const [orden, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(orden, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
};
// Sin puerto pedido se prueban diez seguidos: si otro programa usa el 4100, la app se abre en el 4101.
const puertos = pedido ? [Number(pedido)] : Array.from({ length: 10 }, (_, i) => 4100 + i);
for (const p of datos.ONLINE ? [] : puertos) {
  url = `http://localhost:${p}`;
  const suya = await fetch(url + '/api/salud', { signal: AbortSignal.timeout(2000) }).then(async (r) => (await r.json()).bien === true, () => false).catch(() => false);
  if (suya) { console.log(`\nLa app ya estaba abierta: ${url}\n`); abrir(); process.exit(0); }
}
let servidor;
for (const p of puertos) {
  url = `http://localhost:${p}`;
  try { servidor = await web.arrancar({ puerto: p, direccion }); break; } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
}
if (!servidor) { console.error(`\nOtro programa usa el puerto ${puertos.join(', ')}. Prueba con otro:  PUERTO=4200 npm start\n`); process.exit(1); }
// Solo la app que queda abierta retoma lo que estaba a medias: abrirla dos veces no toca lo que está en marcha.
if (!datos.ONLINE) for (const f of alArrancar) f();
console.log(`\nLa app está abierta en ${url}\nPara cerrarla, pulsa Control + C.\n`);
abrir();
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { servidor.close(); servidor.closeAllConnections(); datos.cerrarTodo(); process.exit(0); });
