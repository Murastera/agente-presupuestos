# Agente de presupuestos

Cuentas el trabajo con tus palabras y la IA te prepara el presupuesto. Lo revisas, lo descargas en PDF o lo envías por correo. Se instala en tu ordenador o en tu servidor, y tus datos se quedan ahí.

![Un presupuesto abierto en la aplicación](capturas/presupuesto.png)

## Instalarla con una IA

Pega esto en una IA que pueda trabajar en tu ordenador, como Claude Code, Codex o Antigravity:

```
Instala en este ordenador la aplicación https://github.com/Murastera/agente-presupuestos
Lee su archivo AGENTS.md y sigue el apartado «En un ordenador».
Hazlo tú todo. Pídeme permiso antes de instalar programas nuevos.
Cuando funcione, ábrela en mi navegador y dime cómo volver a abrirla mañana.
```

Para un servidor, cambia la segunda línea por «sigue el apartado "En un servidor"» y añade cómo se entra en él.

## Instalarla a mano

1. Instala [Node.js](https://nodejs.org/es/download), la versión LTS (22.13 o más nueva).
2. [Descarga el proyecto](https://github.com/Murastera/agente-presupuestos/archive/refs/heads/main.zip) y descomprímelo.
3. Doble clic en `Abrir.command` (Mac) o `Abrir.bat` (Windows). La primera vez tarda un poco más.

Si el Mac no deja abrirlo porque viene de internet: Ajustes del Sistema, Privacidad y seguridad, «Abrir igualmente».

En Linux o desde la terminal: `npm install` y `npm start`. Se abre en http://localhost:4100

## Qué hace

- **Prepara el presupuesto** a partir de lo que le cuentas: partidas, cantidades, IVA, condiciones y cliente.
- **Usa tus tarifas** si las guardas. Se pueden pegar desde Excel. Cuando un precio lo ha estimado la IA, lo marca para que lo revises.
- **Se edita encima del propio documento.** También le puedes pedir el cambio a la IA, y deshacerlo.
- **PDF con tu logo y tu color**, y envío por correo con unos segundos para arrepentirte.
- **Seguimiento:** borrador, enviado, aceptado, rechazado y caducado. Exporta a Excel y CSV.
- **En el móvil** funciona igual, si la instalas en un servidor.

| Inicio | PDF | Móvil |
|---|---|---|
| ![Lista de presupuestos](capturas/inicio.png) | ![PDF de un presupuesto](capturas/pdf.png) | ![La aplicación en el móvil](capturas/movil.png) |

## Qué hace falta

- **Una clave de IA**, que se pega dentro de la aplicación. Vale una de estas: [Gemini](https://aistudio.google.com/apikey), [Claude](https://platform.claude.com/settings/keys) o [ChatGPT](https://platform.openai.com/api-keys). El uso va a tu cuenta.
- **Un correo**, solo si quieres enviar desde aquí. Gmail, iCloud y Yahoo piden una contraseña de aplicación. Outlook y Microsoft 365 no permiten esta conexión: ahí se descarga el PDF y se envía a mano.

## Tus datos

- Se guardan en la carpeta `datos`, en un archivo SQLite. Las contraseñas van cifradas.
- A la IA se envía el texto que escribes, tus tarifas, el nombre y la actividad de tu empresa y, si le pides un cambio, ese presupuesto. Mira las condiciones del proveedor que elijas.
- No hay estadísticas ni avisos a nadie.
- En Ajustes puedes descargar una copia de todo.

## Lo que no hace

No emite facturas ni presenta impuestos. La IA puede equivocarse: revisa cada presupuesto antes de enviarlo. Los impuestos son IVA y retención de IRPF; no está preparada para el IGIC de Canarias.

## Por dentro

Node.js y SQLite, sin compilar nada. Las cuentas van en céntimos enteros y las hace la aplicación, nunca la IA. En un servidor no arranca sin contraseña. Guía para instalarla, actualizarla o cambiarla: [AGENTS.md](AGENTS.md).

## Licencia

[MIT](LICENSE): puedes usarla y cambiarla, también en tu negocio. Hecha por [Keyn Domingos](https://keyndomingos.com), de [Murastera](https://murastera.com). Tipografía [Geist](https://github.com/vercel/geist-font) (OFL) e iconos [Fluent](https://github.com/microsoft/fluentui-system-icons) (MIT).
