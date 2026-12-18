import { textoDeCobranza } from '../../lib/estadoCobranza'

/**
 * Totales por estado de InnovAccess en la vista previa de la importación, agrupados por la etiqueta visible (specs 017 y 019): OK,
 * AVISAR y el MOROSO del enum se dicen "Al corriente" y SUSPENDER, "Moroso". La columna MOROSO de la API también cuenta a los
 * SUSPENDER cuyo ESTATUS del Excel dice MOROSO (keyloop-api #66 y #69, para que cuadre con `porTag`), así que no se puede repartir:
 * va aparte, al final, con lo que de verdad junta. Ninguna etiqueta se repite.
 */
export function totalesInnovAccess(t?: Record<string, number>): string {
  const grupos = new Map<string, number>()
  let mixtos = 0
  for (const [k, n] of Object.entries(t ?? {})) {
    if (!n) continue
    if (k === 'MOROSO') { mixtos += n; continue }
    const etiqueta = textoDeCobranza(k)
    grupos.set(etiqueta, (grupos.get(etiqueta) ?? 0) + n)
  }
  const partes = [...grupos].map(([etiqueta, n]) => `${etiqueta} ${n}`)
  if (mixtos) partes.push(`${mixtos} con atraso dentro de la gracia o morosos que el Excel marca MOROSO`)
  return partes.join(', ') || 'sin TAGs'
}
