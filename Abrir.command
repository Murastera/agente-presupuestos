#!/bin/sh
# Mac: doble clic para abrir la app.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
cd "$(dirname "$0")" || exit 1
if ! command -v npm >/dev/null 2>&1; then
  echo "Falta Node.js. Se descarga gratis en https://nodejs.org/es/download"
  echo "Instálalo y vuelve a hacer doble clic aquí."
  open "https://nodejs.org/es/download"
  exit 1
fi
[ -d node_modules/pdfkit ] || npm install --omit=dev --no-audit --no-fund
npm start
