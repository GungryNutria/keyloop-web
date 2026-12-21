#!/bin/sh
# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
DIR=$(cd "$(dirname "$0")" && pwd -W)
cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }
cap 01-promos-activa-1366 1366,900
cap 01-promos-activa-768 768,1180
cap 02-promos-apagada-1366 1366,900
cap 02-promos-apagada-768 768,1180
cap 03-promos-empieza-1366 1366,900
cap 03-promos-empieza-768 768,1180
cap 04-promos-termino-1366 1366,900
cap 04-promos-termino-768 768,1180
cap 05-promos-error-1366 1366,900
cap 05-promos-error-768 768,1180
cap 06-promos-confirmar-1366 1366,1100
cap 06-promos-confirmar-768 768,1400
cap 11-promos-por-casa-1366 1366,900
cap 07-precios-sin-anualidad-1366 1366,900
cap 07-precios-sin-anualidad-768 768,1300
cap 08-cobro-promo-1366 1366,768
cap 09-cobro-sin-promo-1366 1366,768
cap 10-cobro-promo-dos-tags-1366 1366,900
