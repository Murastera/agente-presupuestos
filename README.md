# Agente de presupuestos

Cuentas el trabajo con tus palabras y la IA te prepara el presupuesto. Lo revisas, lo descargas en PDF o lo envías por correo. Se instala en tu ordenador o en tu servidor, y tus datos se quedan ahí.

![Un presupuesto abierto en la aplicación](capturas/presupuesto.png)

**[Pruébala en el navegador](https://facturas.keyn.cloud)**, sin instalar nada y sin registro. Trae un ejemplo hecho y se borra todo a las 24 horas.

## Instalarla con una IA

Pega esto en una IA que pueda trabajar en tu ordenador, como Claude Code, Codex o Antigravity:

```
Instala en este ordenador la aplicación https://github.com/Murastera/agente-presupuestos
Lee su archivo AGENTS.md y sigue los apartados «En un ordenador» y «Acompañar a la persona».
No sé de informática. Haz tú todo lo que puedas y pídeme permiso antes de instalar programas nuevos.
Cuando esté abierta en mi navegador, ayúdame a conectar la IA y a hacer mi primer presupuesto.
Dime un solo paso cada vez, con el nombre exacto del botón, y espera a que te diga que ya está.
```

La IA la instala y te acompaña paso a paso: la clave, tu logo y tu primer presupuesto. Los demás textos (conectar el correo, instalarla en un servidor o cambiarla) están en [keyn.cloud/facturas](https://keyn.cloud/facturas/).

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

- **Una clave de IA**, que se pega dentro de la aplicación. Vale una de estas: [Gemini](https://aistudio.google.com/apikey), [Claude](https://platform.claude.com/settings/keys) o [ChatGPT](https://platform.openai.com/api-keys). El uso va a tu cuenta. De fábrica usa el modelo pequeño de cada una (con Claude, Haiku 5.5), que basta para esto y cuesta poco. Se cambia en Ajustes.
- **Un correo**, solo si quieres enviar desde aquí. Gmail, iCloud y Yahoo piden una contraseña de aplicación. Con Outlook y Microsoft 365 se entra en la página de Microsoft ([cómo](#outlook-y-microsoft-365)).

## Outlook y Microsoft 365

En la app eliges «Outlook o Microsoft 365», pulsas «Entrar con Microsoft», pegas el código que sale y entras con tu cuenta. La app no ve tu contraseña.

Si te pide un «Id. de la aplicación», se consigue una sola vez. No es una contraseña: solo dice a Microsoft qué aplicación pregunta.

1. Entra en [entra.microsoft.com](https://entra.microsoft.com), en «Registros de aplicaciones», y pulsa «Nuevo registro». Microsoft pide para esto una cuenta de Azure.
2. Pon un nombre, por ejemplo «Presupuestos». En tipos de cuenta, elige la opción que incluye cualquier organización y también las cuentas personales. Pulsa «Registrar».
3. En «Autenticación», activa «Permitir flujos de clientes públicos» y guarda.
4. Copia el «Id. de aplicación (cliente)» y pégalo en la app.

Si no conecta:

- **Outlook.com o Hotmail:** en la web de Outlook, en Configuración, Correo, «Reenvío e IMAP», activa el acceso IMAP.
- **Cuenta de empresa:** el administrador tiene que activar «SMTP autenticado» en tu usuario, y a veces aprobar la aplicación. Lo explica [Microsoft](https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission).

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
