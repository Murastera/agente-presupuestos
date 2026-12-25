// CSV y Excel, como se abren en España.
import { zipSync, strToU8 } from 'fflate';
import { decimal } from '../comun/dinero.js';

// Un texto que empieza por = + - @ podría ejecutarse como fórmula: se le pone un apóstrofo. Los números no se tocan.
const seguro = (t) => (/^[=+\-@\t\r]/.test(t) ? "'" + t : t);

/** columnas: [{titulo, tipo: 'texto'|'dinero'|'fecha', ancho, valor(fila)}]. El dinero va en céntimos y la fecha «2026-12-28». */
export function csv(columnas, filas) {
  const celda = (c, f) => {
    const v = c.valor(f);
    if (v === null || v === undefined || v === '') return '';
    if (c.tipo === 'dinero') return decimal(v).replace('.', ',');
    if (c.tipo === 'fecha') return v.split('-').reverse().join('/');
    const t = seguro(String(v));
    return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const lineas = [columnas.map((c) => c.titulo), ...filas.map((f) => columnas.map((c) => celda(c, f)))];
  return Buffer.from('\ufeff' + lineas.map((l) => l.join(';')).join('\r\n') + '\r\n', 'utf8');
}

const xml = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const letra = (i) => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const dia = (f) => Math.round((Date.parse(f + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);

/** Excel con cabecera fija, filtro y una fila de totales que suma de verdad. */
export function xlsx(hoja, columnas, filas, { totales = true } = {}) {
  const celda = (c, i, n, f) => {
    const v = c.valor(f), r = letra(i) + n;
    if (v === null || v === undefined || v === '') return '';
    if (c.tipo === 'dinero') return `<c r="${r}" s="2"><v>${decimal(v)}</v></c>`;
    if (c.tipo === 'fecha') return `<c r="${r}" s="3"><v>${dia(v)}</v></c>`;
    return `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const cab = columnas.map((c, i) => `<c r="${letra(i)}1" s="1" t="inlineStr"><is><t>${xml(c.titulo)}</t></is></c>`).join('');
  const cuerpo = filas.map((f, k) => `<row r="${k + 2}">${columnas.map((c, i) => celda(c, i, k + 2, f)).join('')}</row>`).join('');
  const fin = filas.length + 1, t = fin + 2;
  const suma = totales && filas.length ? `<row r="${t}"><c r="A${t}" s="1" t="inlineStr"><is><t>Total</t></is></c>${columnas.map((c, i) => (c.tipo === 'dinero' && i ? `<c r="${letra(i)}${t}" s="4"><f>SUM(${letra(i)}2:${letra(i)}${fin})</f><v>${decimal(filas.reduce((s, f) => s + (c.valor(f) || 0), 0))}</v></c>` : '')).join('')}</row>` : '';
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', dec = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const partes = {
    '[Content_Types].xml': `${dec}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${dec}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${dec}<workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(hoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${dec}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${dec}<styleSheet ${ns}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDFE7F7"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="4" fontId="1" fillId="2" applyFont="1" applyFill="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${dec}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho || 14}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${cab}</row>${cuerpo}${suma}</sheetData>${filas.length ? `<autoFilter ref="A1:${letra(columnas.length - 1)}${fin}"/>` : ''}</worksheet>`,
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(partes).map(([k, v]) => [k, strToU8(v)]))));
}
export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const TIPO_CSV = 'text/csv; charset=utf-8';
