// El dinero de la app. Lo usan la pantalla, el PDF, el Excel y las facturas: una sola cuenta para todos.
// Importes en céntimos enteros. Cantidades en milésimas. Porcentajes en centésimas (21 % = 2100).

/** Divide y redondea al más cercano; el medio se aleja del cero, igual en positivo que en negativo. */
function dividir(numerador, divisor) {
  const n = BigInt(numerador), d = BigInt(divisor);
  const abs = n < 0n ? -n : n;
  const r = (abs * 2n + d) / (d * 2n);
  return Number(n < 0n ? -r : r);
}

/** Lee lo que escribe una persona: «1.210,50», «1210.50», «36,30 €». Devuelve un entero o null si no se entiende. */
export function leer(texto, decimales = 2) {
  if (typeof texto === 'number') texto = Number.isFinite(texto) ? String(texto) : '';
  let t = String(texto ?? '').replace(/[\s\u00a0\u202f]|€|eur(os)?|%/gi, '').replace(/[−–]/g, '-');
  let signo = 1;
  if (/^\(.+\)$/.test(t)) { signo = -1; t = t.slice(1, -1); }
  if (/^[+-]/.test(t)) { if (t[0] === '-') signo = -signo; t = t.slice(1); }
  if (!/^\d[\d.,']*$|^[.,]\d+$/.test(t)) return null;
  t = t.replace(/'/g, '');
  const punto = t.lastIndexOf('.'), coma = t.lastIndexOf(',');
  let sep = null; // el separador decimal
  if (punto >= 0 && coma >= 0) sep = punto > coma ? '.' : ',';
  else if (coma >= 0) sep = t.indexOf(',') === coma ? ',' : null;
  else if (punto >= 0) sep = t.indexOf('.') === punto && !/^[1-9]\d{0,2}\.\d{3}$/.test(t) ? '.' : null;
  let entero = t, fraccion = '';
  if (sep) { const i = t.lastIndexOf(sep); entero = t.slice(0, i); fraccion = t.slice(i + 1); }
  if (/[.,]/.test(fraccion)) return null;
  if (/[.,]/.test(entero)) {
    if (!/^\d{1,3}([.,]\d{3})+$/.test(entero) || (entero.includes('.') && entero.includes(','))) return null;
    entero = entero.replace(/[.,]/g, '');
  }
  if ((entero + fraccion).length > 15) return null;
  const valor = dividir(BigInt((entero || '0') + fraccion) * 10n ** BigInt(decimales), 10n ** BigInt(fraccion.length));
  return valor === 0 ? 0 : signo * valor;
}

/** Lee un número escrito por una máquina: un solo punto es siempre el decimal. «1.125» es uno coma ciento veinticinco. */
export const leerMaquina = (texto, decimales = 2) => leer(String(texto ?? '').trim().replace(/^(-?\d+)\.(\d+)$/, '$1,$2'), decimales);

function miles(entero) { return entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

/** Enseña un entero con punto de miles y coma. `recortar` quita los ceros del final («2», «1,5»). */
export function numero(valor, decimales = 2, recortar = false) {
  if (valor === null || valor === undefined) return '';
  const s = String(Math.abs(valor)).padStart(decimales + 1, '0');
  const entero = miles(s.slice(0, s.length - decimales));
  let fraccion = decimales ? s.slice(-decimales) : '';
  if (recortar) fraccion = fraccion.replace(/0+$/, '');
  return (valor < 0 ? '-' : '') + entero + (fraccion ? ',' + fraccion : '');
}
export const euros = (cts, moneda = 'EUR') =>
  cts === null || cts === undefined ? '' : numero(cts) + '\u00a0' + (moneda === 'EUR' ? '€' : moneda);
export const cantidad = (milesimas) => numero(milesimas, 3, true);
export const porcentaje = (centesimas) => numero(centesimas, 2, true) + '\u00a0%';
/** Para máquinas (Excel, CSV): «1210.50». */
export const decimal = (cts) => (cts < 0 ? '-' : '') + Math.trunc(Math.abs(cts) / 100) + '.' + String(Math.abs(cts) % 100).padStart(2, '0');

export const cuota = (base, tipo) => dividir(BigInt(base) * BigInt(tipo), 10000n);
/** Quita el IVA de un precio que ya lo lleva. */
export const sinIva = (precio, tipo) => dividir(BigInt(precio) * 10000n, BigInt(10000 + tipo));

export function importeLinea(l) {
  if (l.precio === null || l.precio === undefined) return null;
  return dividir(BigInt(l.cantidad) * BigInt(l.precio) * BigInt(10000 - (l.descuento || 0)), 10000000n);
}

/** Total = base + impuestos ya redondeados - retención. `faltan` cuenta las líneas sin precio. */
export function totales(lineas, irpf = 0) {
  const porTipo = new Map();
  let faltan = 0, base = 0;
  for (const l of lineas) {
    const importe = importeLinea(l);
    if (importe === null) { faltan++; continue; }
    base += importe;
    porTipo.set(l.iva, (porTipo.get(l.iva) || 0) + importe);
  }
  const ivas = [...porTipo].sort((a, b) => b[0] - a[0]).map(([tipo, b]) => ({ tipo, base: b, cuota: cuota(b, tipo) }));
  const iva = ivas.reduce((s, i) => s + i.cuota, 0);
  const retencion = cuota(base, irpf);
  return { base, ivas, iva, irpf: retencion, total: base + iva - retencion, faltan };
}
