// La base de datos (un archivo SQLite en la carpeta «datos») y los ajustes.
// Un «espacio» son los datos de una persona: su base, sus archivos y su llave. Instalada en un ordenador hay uno solo.
// La versión online abre uno por visitante, y todo lo que pasa en una petición mira solo el suyo.
import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ONLINE = Boolean(process.env.PRUEBA_ONLINE);
const hilo = new AsyncLocalStorage(), alAbrirse = [], abiertos = new Set();
let unico = null;

/** El espacio de quien hace la petición. Sin saber de quién es, se para: nunca se cae en los datos de otro. */
export function espacio() {
  const e = hilo.getStore() || unico;
  if (!e) throw new Error('Petición sin espacio.');
  return e;
}
export const enEspacio = (e, fn) => hilo.run(e, fn);
/** Lo que necesita cada ampliación en un espacio recién abierto: sus tablas, sus carpetas. */
export const alAbrir = (fn) => { alAbrirse.push(fn); if (unico) fn(); };
/** Un dato que vive en memoria y es de cada espacio. */
export const propio = (crear) => { const id = Symbol('propio'); return () => (espacio().memoria[id] ??= crear()); };
export const carpeta = () => espacio().carpeta;
export const db = { prepare: (orden) => espacio().base.prepare(orden), exec: (orden) => espacio().base.exec(orden) };

export function abrirEspacio(carpeta, llave) {
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const base = new DatabaseSync(join(carpeta, 'app.db')), e = { carpeta, llave, base, memoria: {} };
  base.exec(TABLAS);
  abiertos.add(e);
  enEspacio(e, () => { for (const fn of alAbrirse) fn(); });
  return e;
}
export const cerrarEspacio = (e) => { if (abiertos.delete(e)) e.base.close(); };
export const cerrarTodo = () => { for (const e of [...abiertos]) cerrarEspacio(e); };

const TABLAS = `
  PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, nif TEXT NOT NULL DEFAULT '', direccion TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', borrado TEXT);
  CREATE TABLE IF NOT EXISTS tarifas (
    id INTEGER PRIMARY KEY, concepto TEXT NOT NULL, unidad TEXT NOT NULL DEFAULT 'ud', precio INTEGER, iva INTEGER NOT NULL DEFAULT 2100, borrado TEXT);
  CREATE TABLE IF NOT EXISTS presupuestos (
    id INTEGER PRIMARY KEY, numero TEXT NOT NULL UNIQUE, titulo TEXT NOT NULL DEFAULT '', fecha TEXT NOT NULL,
    validez INTEGER NOT NULL DEFAULT 30, cliente_id INTEGER REFERENCES clientes(id), cliente TEXT NOT NULL DEFAULT '{}',
    lineas TEXT NOT NULL DEFAULT '[]', irpf INTEGER NOT NULL DEFAULT 0, notas TEXT NOT NULL DEFAULT '', dudas TEXT NOT NULL DEFAULT '[]',
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','enviado','aceptado','rechazado')),
    creado TEXT NOT NULL, borrado TEXT);
  CREATE TABLE IF NOT EXISTS envios (
    id INTEGER PRIMARY KEY, presupuesto_id INTEGER NOT NULL REFERENCES presupuestos(id), para TEXT NOT NULL, asunto TEXT NOT NULL,
    texto TEXT NOT NULL, pdf BLOB NOT NULL, estado TEXT NOT NULL, enviar_en INTEGER NOT NULL, error TEXT, creado TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS actividad (
    id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, ref INTEGER NOT NULL, texto TEXT NOT NULL, cuando TEXT NOT NULL);
`;

/** Todo o nada. */
export function transaccion(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const ahora = () => new Date().toISOString();
/** Fecha de hoy en España, «2026-12-28». */
export const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ || 'Europe/Madrid' }).format(new Date());
export const apuntar = (tipo, ref, texto) =>
  db.prepare('INSERT INTO actividad (tipo, ref, texto, cuando) VALUES (?,?,?,?)').run(tipo, ref, texto, ahora());
export const actividad = (tipo, ref) =>
  db.prepare('SELECT texto, cuando FROM actividad WHERE tipo = ? AND ref = ? ORDER BY id DESC LIMIT 50').all(tipo, ref);

export function ajuste(clave, defecto = null) {
  const f = db.prepare('SELECT valor FROM ajustes WHERE clave = ?').get(clave);
  return f ? JSON.parse(f.valor) : defecto;
}
export function guardarAjuste(clave, valor) {
  if (valor === null) db.prepare('DELETE FROM ajustes WHERE clave = ?').run(clave);
  else db.prepare('INSERT INTO ajustes VALUES (?,?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(clave, JSON.stringify(valor));
}

// Las claves (IA y correo) se guardan cifradas. La llave está en un archivo aparte que no entra en la copia de seguridad.
if (!ONLINE) {
  const carpeta = resolve(process.env.DATOS || join(import.meta.dirname, '..', 'datos')), archivo = join(carpeta, '.llave');
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  if (!existsSync(archivo)) writeFileSync(archivo, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  unico = abrirEspacio(carpeta, Buffer.from(readFileSync(archivo, 'utf8').trim(), 'hex'));
}

export function guardarSecreto(clave, texto) {
  if (texto === null) return guardarAjuste('secreto:' + clave, null);
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', espacio().llave, iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  guardarAjuste('secreto:' + clave, Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64'));
}
export function secreto(clave) {
  const v = ajuste('secreto:' + clave);
  if (!v) return null;
  try {
    const b = Buffer.from(v, 'base64'), d = createDecipheriv('aes-256-gcm', espacio().llave, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; } // copia restaurada con otra llave: se vuelve a conectar
}
