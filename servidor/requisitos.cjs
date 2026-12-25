// Se ejecuta antes de arrancar. Está escrito para que lo entienda cualquier Node, también uno antiguo.
var v = process.versions.node.split('.').map(Number);
if (v[0] < 22 || (v[0] === 22 && v[1] < 13)) {
  console.error('\nTienes Node ' + process.versions.node + ' y hace falta el 22.13 o uno más nuevo.\nSe descarga gratis en https://nodejs.org/es/download\n');
  process.exit(1);
}
if (!require('fs').existsSync(require('path').join(__dirname, '..', 'node_modules', 'pdfkit'))) {
  console.error('\nFalta un paso. Ejecuta primero:  npm install\n');
  process.exit(1);
}
