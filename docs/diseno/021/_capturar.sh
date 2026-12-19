#!/bin/sh
# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
DIR=$(cd "$(dirname "$0")" && pwd -W)
cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }
cap 01-config-avisos-1366 1366,1100
cap 01-config-avisos-768 768,1400
cap 02-config-segundo-aviso-1366 1366,1100
cap 02-config-segundo-aviso-768 768,1400
cap 03-config-no-disponible-1366 1366,1100
cap 03-config-no-disponible-768 768,1400
cap 04-texto-avisos-1366 1366,900
cap 04-texto-avisos-768 768,1180
cap 05-ficha-acepta-1366 1366,768
cap 05-ficha-acepta-768 768,1100
cap 06-ficha-confirmar-1366 1366,768
cap 06-ficha-confirmar-768 768,1100
cap 07-ficha-quitar-1366 1366,768
cap 07-ficha-quitar-768 768,1100
cap 08-ficha-sin-celular-1366 1366,1000
cap 08-ficha-sin-celular-768 768,1400
cap 09-editar-telefono-1366 1366,768
cap 09-editar-telefono-768 768,1100
cap 10-historial-1366 1366,1000
cap 10-historial-768 768,1240
cap 11-caja-resumen-1366 1366,900
cap 11-caja-resumen-768 768,1180
cap 12-caja-resumen-estados-1366 1366,640
cap 12-caja-resumen-estados-768 768,900
cap 13-perfil-avisos-360 360,1000
cap 13-perfil-avisos-1366 1366,768
cap 14-perfil-sin-avisos-360 360,1000
cap 14-perfil-sin-avisos-1366 1366,768
cap 15-activar-casilla-360 360,820
cap 15-activar-casilla-1366 1366,768
