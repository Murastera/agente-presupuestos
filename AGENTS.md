# Para la IA que instala o cambia esta app

La persona que te lo pide puede no saber de informática. Háblale en su idioma, con frases cortas y sin tecnicismos. Haz tú todos los pasos. Pregunta solo lo que no puedas averiguar.

**Qué es:** una app web que prepara presupuestos con IA. Node.js y SQLite, sin compilar nada. Los datos se quedan en la carpeta `datos/`.

**Nunca:**
- pidas en el chat la clave de la IA ni la contraseña del correo. La persona las pega dentro de la app.
- borres ni sobrescribas la carpeta `datos/` ni el archivo `.env`.
- abras la app a internet sin `CLAVE_ACCESO`. La app tampoco te deja.

## En un ordenador

1. Comprueba Node con `node --version`. Hace falta 22.13 o más nuevo. Si falta o es antiguo, instala la versión LTS: en Mac `brew install node` si hay Homebrew, en Windows `winget install OpenJS.NodeJS.LTS`, o el instalador de https://nodejs.org/es/download. Pide permiso antes de instalarlo.
2. Descarga el proyecto en la carpeta personal, en `agente-presupuestos`. Si ya existe, pasa a «Actualizar».
   - Con git: `git clone https://github.com/Murastera/agente-presupuestos.git`
   - Sin git: descarga https://github.com/Murastera/agente-presupuestos/archive/refs/heads/main.zip, descomprímelo y cambia el nombre de la carpeta a `agente-presupuestos`.
3. Dentro de la carpeta: `npm install --omit=dev --no-audit --no-fund`
4. Arráncala en segundo plano, de forma que siga abierta cuando acabes. En Mac y Linux: `nohup npm start > app.log 2>&1 &`. En Windows, en PowerShell: `Start-Process Abrir.bat`. La dirección sale escrita al arrancar: es `http://localhost:4100`, o el puerto siguiente si otro programa usa ese.
5. Comprueba que esa dirección con `/api/salud` detrás responde `{"bien":true}`.
6. Abre la dirección en el navegador de la persona.
7. Dile: que ya está, que para abrirla otro día haga doble clic en `Abrir.command` (Mac) o `Abrir.bat` (Windows) dentro de la carpeta, que mientras la use deje abierta la ventana que sale, y que el primer paso en pantalla es «Conectar IA». Si el Mac no deja abrir el archivo: Ajustes del Sistema, Privacidad y seguridad, «Abrir igualmente».

**Para pararla:** Control + C en su ventana, o cerrarla. Si está en segundo plano, busca el proceso que escucha en su puerto (`lsof -ti tcp:4100 -sTCP:LISTEN`; en Windows, `Get-NetTCPConnection -LocalPort 4100 -State Listen`), comprueba que es `servidor/index.js` de esta carpeta y termina solo ese.

## En un servidor

Hace falta un servidor Linux con acceso por SSH y Docker con Compose. Si no hay Docker, instálalo con la guía oficial: https://docs.docker.com/engine/install/

1. Descarga el proyecto en el servidor, en `~/agente-presupuestos`, como en el punto 2 de arriba.
2. Copia `.env.example` como `.env`. En `CLAVE_ACCESO` pon una contraseña nueva hecha con `openssl rand -hex 12`. Protégelo con `chmod 600 .env`.
3. En `DOMINIO` pon la dirección:
   - Si la persona tiene dominio, pídele uno del estilo `presupuestos.suempresa.es` y que apunte ese nombre a la IP del servidor con un registro A.
   - Si no tiene, usa `<IP con guiones>.sslip.io`. Ejemplo: `203-0-113-7.sslip.io`. Es un servicio público y gratuito que convierte la IP en una dirección.
4. Mira si los puertos 80 y 443 están libres con `ss -ltn`.
   - Libres: `docker compose --profile web up -d --build`. Pone la app con https.
   - Ocupados por otro servidor web: `docker compose up -d --build`. La app queda en `127.0.0.1:4100`. Añade ese destino al servidor web que ya hay, con https, y que pase las cabeceras `Host` original y `X-Forwarded-Proto` (en Nginx, `proxy_set_header Host $host;` y `proxy_set_header X-Forwarded-Proto $scheme;`; en Apache, `ProxyPreserveHost On`). Sin ellas no deja entrar. No pares ni cambies los otros servicios.
5. Comprueba que `https://<DOMINIO>/api/salud` responde `{"bien":true}`.
6. Da a la persona la dirección y la contraseña, y dile que la guarde. También está en el archivo `.env` del servidor.

## Añadir Facturas (ampliación VIP)

La persona tiene un archivo `facturas-vip.zip`, con una carpeta `facturas` dentro. Si no te dice dónde está, busca en Descargas.

1. Encuentra dónde está instalada la app: suele ser `agente-presupuestos` en la carpeta personal, o el servidor.
2. Pide a la persona que descargue una copia en Ajustes, «Copia de seguridad». Luego descomprime el zip en `modulos/`, para que quede `modulos/facturas/servidor.js`. Si ya había una carpeta `modulos/facturas`, sustitúyela entera: así se actualiza. No toques `datos/`: ahí están las facturas.
3. En un ordenador: `npm install --omit=dev --no-audit --no-fund`, para la app y vuelve a arrancarla. En un servidor: copia antes el zip con `scp` y ejecuta `docker compose up -d --build` (con `--profile web` si se instaló así).
4. Comprueba que en el menú aparece «Facturas». Sin navegador: `/modulos/facturas/app.js` responde 200. Si la persona ya tenía la página abierta, dile que la recargue.

## Actualizar

1. Pide a la persona que descargue una copia en Ajustes, «Copia de seguridad».
2. Para la app. Si no la paras, seguirá abierta la versión vieja. Con git: `git checkout package-lock.json && git pull`. Si git no deja porque hay archivos cambiados, son cambios de la persona: guárdalos con `git stash`, actualiza, recupéralos con `git stash pop` y dile qué ha pasado. Sin git: descarga el zip nuevo y copia los archivos encima, sin tocar `datos/`, `.env` ni `modulos/`.
3. Repite `npm install --omit=dev --no-audit --no-fund` y arranca. En un servidor, `docker compose up -d --build` con las mismas opciones.

## Recuperar una copia

Para la app. Cambia el nombre de la carpeta `datos` a `datos-anterior`: no mezcles la copia con los archivos que hay. Descomprime la copia dentro de la carpeta del proyecto (trae su carpeta `datos`) y arranca. En un servidor haz lo mismo en el volumen `/datos`: aparta antes `app.db`, `app.db-wal` y `app.db-shm`, y deja los archivos con dueño `node`. Las contraseñas no van en la copia: hay que conectar otra vez la IA y el correo.

## Si algo falla

- **«Hace falta Node 22.13»**: instala la versión LTS y abre una terminal nueva.
- **Gemini dice que la clave no vale y es nueva**: puede tardar un minuto en activarse.
- **Gmail no acepta la contraseña**: hace falta una contraseña de aplicación, https://myaccount.google.com/apppasswords, con la verificación en dos pasos activada.
- **Outlook, Hotmail o Microsoft 365**: no se entra con contraseña, sino en la página de Microsoft con un código. Si la app pide un Id., los pasos están en README.md, «Outlook y Microsoft 365». Para no pegarlo en la pantalla, vale la variable `MICROSOFT_ID`. Si avisa de «SMTP autenticado», lo activa el administrador de la empresa.

## Si la persona quiere cambiar la app

- `servidor/`: datos, IA, correo, PDF y rutas. `web/`: la pantalla, en JavaScript sin compilar. `comun/dinero.js`: todas las cuentas, compartidas entre los dos.
- El dinero va en céntimos enteros. Las cantidades, en milésimas. Los porcentajes, en centésimas.
- La IA nunca hace las cuentas ni envía nada: prepara, y la persona revisa.
- Lo que escribe la gente se pone en pantalla como texto, nunca como HTML.
- El aspecto: franja azul arriba, tarjetas blancas sin sombra sobre gris, tablas con columnas, botón principal negro y el nombre dentro de cada campo. Los colores y los radios están al principio de `web/app.css`; no pongas otros sueltos.
- Cada tarea usa su modelo (`servidor/ia.js`): uno potente para los presupuestos y uno barato para leer facturas. Se cambian en Ajustes.
- Las instrucciones para la IA están en `servidor/presupuestos.js`, en `SISTEMA`.
- Después de un cambio: `npm test`, arranca y prueba en el navegador lo que has tocado, en ordenador y en móvil.
