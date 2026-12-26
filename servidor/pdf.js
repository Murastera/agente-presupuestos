// El presupuesto en PDF. Mismo aspecto que el papel de la pantalla.
import PDFDocument from 'pdfkit';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { carpeta } from './datos.js';
import { euros, cantidad, porcentaje, importeLinea, totales } from '../comun/dinero.js';

const F = join(import.meta.dirname, 'fuentes'); // en TTF: pdfkit falla con WOFF2 y tildes
const TINTA = '#0b1020', GRIS = '#4b5266', RAYA = '#d6deee';
export const fechaCorta = (f) => f.split('-').reverse().join('/');
export function sumarDias(f, dias) { const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); }
export const archivoLogo = () => join(carpeta(), 'logo.png');

export function pdfPresupuesto(p, empresa) {
  return new Promise((ok, mal) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 50, left: 50, right: 50, bottom: 60 }, bufferPages: true, lang: 'es-ES',
      info: { Title: `Presupuesto ${p.numero}`, Author: empresa.nombre || '' } });
    const trozos = []; doc.on('data', (t) => trozos.push(t)); doc.on('end', () => ok(Buffer.concat(trozos))); doc.on('error', mal);
    for (const [n, g] of [['n', 400], ['m', 500], ['b', 600]]) doc.registerFont(n, join(F, `geist-${g}.ttf`));
    const color = empresa.color || '#2f54c4', X = 50, ANCHO = 495, FIN = 842 - 70;
    // La letra Geist latina no tiene todos los símbolos del mundo: lo que falta se quita en vez de dejar un cuadrado.
    const limpio = (t) => String(t ?? '').replace(/\r/g, '').replace(/[^\n\u0020-\u007e\u00a0-\u00ff\u0131\u0152\u0153\u02c6\u02dc\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac\u2122\u2212]/g, (c) => (c === '\t' ? ' ' : c.normalize('NFD').replace(/[^\u0020-\u007e]/g, '')));
    const t = (texto, x, y, { f = 'n', s = 9.5, c = TINTA, w = ANCHO, align = 'left' } = {}) => { doc.font(f).fontSize(s).fillColor(c).text(limpio(texto), x, y, { width: w, align, lineGap: 2 }); return doc.y; };
    const alto = (texto, w, f = 'n', s = 9.5) => { doc.font(f).fontSize(s); return doc.heightOfString(limpio(texto), { width: w, lineGap: 2 }); };

    // Cabecera
    let y = 50, yIzq = y;
    if (existsSync(archivoLogo())) { try { doc.image(archivoLogo(), X, y, { fit: [170, 54] }); yIzq = y + 64; } catch { /* logo ilegible */ } }
    yIzq = t(empresa.nombre || '', X, yIzq, { f: 'b', s: 12, w: 260 });
    const datosEmpresa = [empresa.nif, empresa.direccion, empresa.telefono, empresa.email, empresa.web].filter(Boolean).join('\n');
    if (datosEmpresa) yIzq = t(datosEmpresa, X, yIzq + 2, { c: GRIS, s: 9, w: 260 });
    let yDer = t('Presupuesto', 345, y, { f: 'b', s: 20, w: 200, align: 'right', c: color });
    yDer = t(p.numero, 345, yDer, { f: 'm', s: 10.5, w: 200, align: 'right' });
    yDer = t(`Fecha: ${fechaCorta(p.fecha)}\nVálido hasta: ${fechaCorta(sumarDias(p.fecha, p.validez))}`, 345, yDer + 6, { c: GRIS, s: 9, w: 200, align: 'right' });
    y = Math.max(yIzq, yDer) + 22;

    // Cliente
    const c = p.cliente || {};
    if (c.nombre) {
      y = t('Para', X, y, { c: GRIS, s: 9 });
      y = t(c.nombre, X, y, { f: 'b', s: 11.5 });
      const d = [c.nif, c.direccion, [c.telefono, c.email].filter(Boolean).join('  ')].filter(Boolean).join('\n');
      if (d) y = t(d, X, y + 1, { c: GRIS, s: 9, w: 330 });
      y += 18;
    }
    if (p.titulo) y = t(p.titulo, X, y, { f: 'b', s: 13 }) + 12;

    // Líneas
    const variosIva = new Set(p.lineas.map((l) => l.iva)).size > 1;
    const col = variosIva ? [[X, 243, 'left'], [300, 60, 'right'], [366, 70, 'right'], [440, 34, 'right'], [475, 70, 'right']] : [[X, 270, 'left'], [325, 65, 'right'], [395, 70, 'right'], null, [470, 75, 'right']];
    const cabecera = () => {
      ['Concepto', 'Cantidad', 'Precio', 'IVA', 'Importe'].forEach((h, i) => col[i] && t(h, col[i][0], y, { w: col[i][1], align: col[i][2], f: 'm', s: 8.5, c: GRIS }));
      y += 15; doc.moveTo(X, y).lineTo(X + ANCHO, y).lineWidth(1.2).strokeColor(color).stroke(); y += 8;
    };
    const sitio = (h) => { if (y + h > FIN) { doc.addPage(); y = 50; return true; } return false; };
    sitio(60); cabecera();
    for (const l of p.lineas) {
      const hc = alto(l.concepto || ' ', col[0][1], 'm'), hd = l.detalle ? alto(l.detalle, col[0][1], 'n', 8.5) + 2 : 0;
      if (sitio(Math.min(hc + hd + 14, 640))) cabecera();
      const importe = importeLinea(l), yl = y, pagina = doc.bufferedPageRange().count;
      t(`${cantidad(l.cantidad)}${l.unidad ? ' ' + l.unidad : ''}`, col[1][0], yl, { w: col[1][1], align: 'right' });
      t(l.precio === null ? '' : euros(l.precio), col[2][0], yl, { w: col[2][1], align: 'right' });
      if (col[3]) t(porcentaje(l.iva), col[3][0], yl, { w: col[3][1], align: 'right', c: GRIS });
      t(importe === null ? '' : euros(importe), col[4][0], yl, { w: col[4][1], align: 'right', f: 'm' });
      y = t(l.concepto, col[0][0], yl, { w: col[0][1], f: 'm' });
      if (l.descuento) y = t(`Descuento del ${porcentaje(l.descuento)}`, col[0][0], y, { w: col[0][1], s: 8.5, c: GRIS });
      if (l.detalle) y = t(l.detalle, col[0][0], y + 1, { w: col[0][1], s: 8.5, c: GRIS });
      if (doc.bufferedPageRange().count === pagina) y = Math.max(y, yl + 14);
      y += 6; doc.moveTo(X, y).lineTo(X + ANCHO, y).lineWidth(0.5).strokeColor(RAYA).stroke(); y += 8;
    }

    // Totales
    const s = totales(p.lineas, p.irpf);
    const filas = [['Base imponible', euros(s.base)], ...s.ivas.map((i) => [`IVA ${porcentaje(i.tipo)}${s.ivas.length > 1 ? ` de ${euros(i.base)}` : ''}`, euros(i.cuota)]), ...(p.irpf ? [[`Retención IRPF ${porcentaje(p.irpf)}`, euros(-s.irpf)]] : [])];
    sitio(filas.length * 17 + 50); y += 6;
    for (const [a, b] of filas) { t(a, 300, y, { w: 150, c: GRIS }); t(b, 445, y, { w: 100, align: 'right' }); y += 17; }
    y += 3; doc.moveTo(300, y).lineTo(545, y).lineWidth(1.2).strokeColor(color).stroke(); y += 8;
    t('Total', 300, y, { w: 100, f: 'b', s: 13 }); t(euros(s.total), 400, y - 1, { w: 145, align: 'right', f: 'b', s: 15, c: color }); y += 34;

    // Condiciones y firma
    const notas = [p.notas, empresa.condiciones].filter(Boolean).join('\n\n');
    if (notas) {
      const h = alto(notas, ANCHO, 'n', 9);
      if (h < 600) sitio(h + 20);
      t('Condiciones', X, y, { f: 'm', s: 9.5 }); y = t(notas, X, doc.y + 2, { s: 9, c: GRIS }) + 20;
    }
    sitio(76);
    doc.roundedRect(X, y, ANCHO, 62, 8).lineWidth(0.8).strokeColor(RAYA).stroke();
    t('Aceptado por', X + 14, y + 10, { s: 8.5, c: GRIS, w: 200 }); t('Fecha y firma', 330, y + 10, { s: 8.5, c: GRIS, w: 200 });

    // Pie en todas las páginas
    const { count } = doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      doc.switchToPage(i); doc.page.margins.bottom = 0;
      t([empresa.nombre, p.numero].filter(Boolean).join('  |  '), X, 806, { s: 8, c: GRIS, w: 380 });
      t(`Página ${i + 1} de ${count}`, 445, 806, { s: 8, c: GRIS, w: 100, align: 'right' });
    }
    doc.end();
  });
}
