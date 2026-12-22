#!/bin/sh
# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
DIR=$(cd "$(dirname "$0")" && pwd -W)
cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }
cap 01-acceso-abierto-1366 1366,768
cap 02-acceso-suspendido-1366 1366,768
cap 03-confirmar-suspender-1366 1366,768
cap 04-confirmar-reabrir-1366 1366,768
cap 05-caja-falta-suspender-1366 1366,768
cap 05-caja-falta-suspender-360 360,640
cap 06-caja-suspendido-1366 1366,768
cap 06-caja-suspendido-360 360,640
cap 07-caja-falta-reabrir-1366 1366,768
cap 07-caja-falta-reabrir-360 360,640
cap 08-carga-suspendido-1366 1366,768
cap 09-carga-reabierto-1366 1366,768
cap 10-ficha-padre-1366 1366,768
cap 10-ficha-padre-360 360,1112
cap 11-ficha-dos-tags-1366 1366,768
cap 12-cambiar-relacion-1366 1366,768
cap 12-cambiar-relacion-360 360,740
cap 13-falta-relacion-1366 1366,768
cap 13-falta-relacion-360 360,1156
cap 14-ficha-personal-1366 1366,768
cap 14-ficha-personal-360 360,1112
cap 15-busqueda-1366 1366,560
cap 15-busqueda-360 360,560
cap 16-alta-escolar-1366 1366,768
cap 16-alta-escolar-360 360,1092
cap 17-alta-escolar-error-1366 1366,768
cap 17-alta-escolar-error-360 360,1092
cap 18-ciclo-sin-capturar-1366 1366,768
cap 19-ciclo-error-1366 1366,768
cap 20-ciclo-terminado-1366 1366,768
