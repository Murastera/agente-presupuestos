# Ampliaciones

Cada carpeta de aquí con un `servidor.js` se carga sola al arrancar. Ejemplo: `modulos/facturas/`.

`servidor.js` exporta una función que recibe la base de datos, las rutas, la IA, el correo, las cuentas y los exportadores, y devuelve `{ nombre, icono }`. Si además devuelve `alArrancar`, se llama cuando la app ya está abierta. La pantalla va en `web/app.js`, que exporta `pantalla()` y, si hace falta, `ficha()`, y en `web/app.css`.
