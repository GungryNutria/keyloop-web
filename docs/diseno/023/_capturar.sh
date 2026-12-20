#!/bin/sh
# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
DIR=$(cd "$(dirname "$0")" && pwd -W)
cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }
cap 01-crear-contrasena-casillas-1366 1366,940
cap 01-crear-contrasena-casillas-360 360,1000
cap 02-crear-contrasena-lista-1366 1366,940
cap 02-crear-contrasena-lista-360 360,1000
cap 03-aviso-publico-1366 1366,1400
cap 03-aviso-publico-360 360,1900
cap 04-reaceptar-1366 1366,768
cap 04-reaceptar-360 360,740
cap 05-pie-entrada-1366 1366,768
cap 05-pie-entrada-360 360,740
cap 06-pie-portal-1366 1366,768
cap 06-pie-portal-360 360,740
cap 07-aviso-desactualizado-1366 1366,960
cap 07-aviso-desactualizado-360 360,1060
