// Las cuentas, con cifras hechas a mano. Se ejecuta con: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { leer, leerMaquina, cuota, sinIva, totales, decimal } from '../comun/dinero.js';

test('lee importes como se escriben en España', () => {
  assert.equal(leer('1.210,50 €'), 121050);
  assert.equal(leer('1210.50'), 121050);
  assert.equal(leer('36,3'), 3630);
  assert.equal(leer('abc'), null);
});
test('un número de la IA con tres decimales no se multiplica por mil', () => {
  assert.equal(leerMaquina('1.125', 3), 1125);
  assert.equal(leerMaquina(1.125, 3), 1125);
  assert.equal(leerMaquina('-1210.50'), -121050);
  assert.equal(leerMaquina('1.210,50'), 121050);
  assert.equal(leer('1.125', 3), 1125000); // una persona en España escribe así mil ciento veinticinco
});
test('el redondeo es igual en positivo y en negativo', () => {
  assert.equal(cuota(125050, 2100), 26261); // 262,605
  assert.equal(cuota(-125050, 2100), -26261);
});
test('saca la base de un precio con IVA', () => assert.equal(sinIva(90000, 2100), 74380));
test('suma por tipo de IVA y resta la retención', () => {
  const t = totales([{ cantidad: 80000, precio: 650, iva: 2100 }, { cantidad: 1000, precio: 9500, iva: 1000, descuento: 1000 }], 1500);
  // 520,00 al 21 % = 109,20. 95,00 menos 10 % = 85,50 al 10 % = 8,55. Retención: 15 % de 605,50 = 90,83 (90,825)
  assert.equal(decimal(t.base), '605.50');
  assert.equal(decimal(t.total), '632.42');
});
