# Pantalla 3 · Configuración > Precios (privada Por casa)
Frames: `09` (formulario) · `10` (confirmar cambio de la cuota). Solo escritorio.

## Cambios (solo si `configuracion.modalidadCobro === 'por_unidad'`; en Por TAG la pantalla queda idéntica, D-2)
- Nota al inicio del panel, `Typography` normal: `Esta privada cobra **por casa**: la cuota de cada casa cubre los TAGs de sus residentes.`
- Campo nuevo, **primero** en la cuadrícula: `CampoMonto` etiqueta **Cuota mensual por casa**, ayuda `Una sola cuota para todas las casas.` Campo de la tarifa: `mensualUnidad` (centavos).
- Ayudas nuevas (solo en Por casa):
  - Residente · mensualidad: `No se cobra mientras la privada sea por casa; se usa si regresa a Por TAG.`
  - Nuevo TAG (sin renombrar, D-1): `En una casa, un TAG nuevo cobra solo este plástico.`
  - Anualidad · meses que se cobran de 12: `Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.` (reemplaza la ayuda actual solo en Por casa).
- Confirmación: igual que hoy; la etiqueta entra en `ETIQUETA` → título `Confirmar cambio: cuota mensual por casa`, fila `Cuota mensual por casa` · `$550.00 → $600.00`. Nota igual que hoy.
- Primeros precios en privada Por casa: "Cuota mensual por casa" es obligatoria como los demás (`Todos los campos son obligatorios.`).
- Si la cuota guardada es $0.00 en una privada Por casa, debajo del campo, en `faltaDato`: `La cuota está en $0.00: las casas no pagan cuota hasta que la captures.` (`role=status`).

## Teclado y accesibilidad
Sin cambios de patrón: `CampoMonto` con etiqueta visible, ayuda en `aria-describedby`; el foco inicial no cambia. Al confirmar, foco en Volver (PanelConfirmar).
