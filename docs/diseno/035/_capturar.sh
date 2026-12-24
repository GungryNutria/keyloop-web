#!/bin/sh
# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
DIR=$(cd "$(dirname "$0")" && pwd -W)
cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }
cap 01-descuento-360 360,740
cap 01-descuento-1366 1366,768
cap 02-descuento-listo-360 360,850
cap 02-descuento-listo-1366 1366,768
cap 03-anular-360 360,1250
cap 03-anular-1366 1366,768
cap 04-anulado-360 360,870
cap 04-anulado-1366 1366,768
cap 05-suspender-360 360,1230
cap 05-suspender-1366 1366,768
cap 06-suspendido-360 360,740
cap 06-suspendido-1366 1366,768
cap 07-cancelar-gasto-360 360,740
cap 07-cancelar-gasto-1366 1366,768
cap 08-gasto-cancelado-360 360,900
cap 08-gasto-cancelado-1366 1366,768
cap 09-ajuste-360 360,740
cap 09-ajuste-1366 1366,768
cap 10-error-anular-360 360,1370
cap 10-error-anular-1366 1366,768
cap 11-error-dia-cerrado-360 360,1370
cap 11-error-dia-cerrado-1366 1366,850
cap 12-error-conexion-360 360,740
cap 12-error-conexion-1366 1366,768
cap 13-propia-pendiente-360 360,1094
cap 13-propia-pendiente-1366 1366,768
cap 14-mis-solicitudes-360 360,840
cap 14-mis-solicitudes-1366 1366,768
cap 15-cajero-360 360,940
cap 15-cajero-1366 1366,768
cap 16-supervisor-360 360,940
cap 16-supervisor-1366 1366,768
cap 17-historial-360 360,1570
cap 17-historial-1366 1366,944
cap 18-historial-filtrado-360 360,1076
cap 18-historial-filtrado-1366 1366,768
cap 19-historial-vacio-360 360,740
cap 19-historial-vacio-1366 1366,768
cap 00-resumen 1800,2500
