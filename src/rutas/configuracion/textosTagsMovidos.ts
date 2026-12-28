import type { components } from '../../api/tipos'
import { formatoNumero } from '../../lib/formato'

// Spec 047 (docs/diseno/047/spec): los TAGs que la importación pasa de una persona a otra y los que no se mueven. Sin DOM.

export type CambianDePersona = components['schemas']['TagsQueCambianDePersonaDto']
export type TagQueCambia = CambianDePersona['lista'][number]
export type NoSeMueven = components['schemas']['TagsQueNoSeMuevenDto']
export type TagQueNoSeMueve = NoSeMueven['lista'][number]

const tags = (n: number) => `${formatoNumero(n)} ${n === 1 ? 'TAG' : 'TAGs'}`
const cambia = (n: number) => (n === 1 ? 'cambia' : 'cambian')
/** Con más de 10 el aviso dice «Son muchos». Si se resalta o no lo decide la API. */
const SON_MUCHOS = 10

// --- cambian de persona ---

export const FICHA: Record<TagQueCambia['ficha'], string> = { nueva: 'Se le hace su ficha', existente: 'Ya tiene ficha: va a la suya', aparte: 'Se le hace ficha aparte' }
export const leQueda = (n: number): string => `${n === 1 ? 'Le queda' : 'Le quedan'} ${tags(n)}`

export function tituloResaltado({ resaltar, total, tagsDelArchivo }: CambianDePersona): string | null {
  return resaltar ? `${total > SON_MUCHOS ? 'Son muchos' : 'Revisa bien'}: ${formatoNumero(total)} de los ${tags(tagsDelArchivo)} del archivo ${cambia(total)} de persona` : null
}
export const sinTag = ({ personasSinTag: n }: CambianDePersona): string | null => (n === 0 ? null : n === 1 ? '1 persona se queda sin TAG: va primero.' : `${formatoNumero(n)} personas se quedan sin TAG: van primero.`)

// --- no se mueven ---

const BLOQUEO: Record<NonNullable<TagQueNoSeMueve['bloqueo']>, string> = { perdido: 'perdido', robado: 'robado', danado: 'dañado' }
export const quienLoTiene = (t: TagQueNoSeMueve): string => t.loTiene ?? (t.loTuvo ? `Nadie. Era de ${t.loTuvo}` : 'Nadie')
/** Uno repuesto o de una venta anulada que el archivo quiere reactivarle a quien ya lo tenía: no cambia de persona. */
export const esLaMisma = (t: TagQueNoSeMueve): boolean => t.loTiene === t.enElArchivo

export function detalleDeNoMueve(t: TagQueNoSeMueve): { porque: string; haz: string } {
  switch (t.motivo) {
    case 'BLOQUEADO': return {
      porque: t.bloqueo ? `Está bloqueado: ${BLOQUEO[t.bloqueo]}.` : 'Está bloqueado.',
      haz: `${t.bloqueo === 'perdido' || t.bloqueo === 'robado' ? 'Si ya apareció' : 'Si ya se puede usar'}, quítale el bloqueo en Inventario y vuelve a subir el archivo.`,
    }
    case 'REPUESTO': return { porque: t.repuestoPor ? `Se repuso con el TAG ${t.repuestoPor}.` : 'Se repuso con otro TAG.', haz: 'Importar no reactiva uno repuesto. Corrige el número en el Excel.' }
    // Sin diseño: propuesta en el tono de los demás.
    case 'VENTA_ANULADA': return { porque: 'Se anuló su venta.', haz: 'Importar no lo reactiva. Corrige el número en el Excel o véndelo otra vez en la caja.' }
    case 'SOLICITUD_PENDIENTE': return { porque: conNombre(t, 'una solicitud por autorizar'), haz: 'Cuando se resuelva, vuelve a subir el archivo.' }
    case 'PAGO_EN_LINEA': return { porque: conNombre(t, 'un pago en línea en curso'), haz: 'Cuando termine, vuelve a subir el archivo.' }
  }
}
const conNombre = (t: TagQueNoSeMueve, que: string) => (t.loTiene ? `${t.loTiene} tiene ${que}.` : `Tiene ${que}.`)

/** En el panel de Errores, que los cuenta: dónde están. Nulo si no hay. */
export function enErrores(otros: number, noSeMueven: number): string | null {
  if (noSeMueven === 0) return null
  const uno = noSeMueven === 1
  const quien = otros > 0 ? (uno ? 'Otra está' : `Otras ${formatoNumero(noSeMueven)} están`) : uno ? 'Está' : `Las ${formatoNumero(noSeMueven)} están`
  return `${quien} arriba, en «TAGs que no se mueven».`
}

// --- confirmar ---

export interface ResumenDelDialogo { resaltar: boolean; titulo: string; aviso: string | null; puntos: string[]; boton: string }
/** Nulo si ningún TAG cambia de persona. */
export function resumenDelDialogo(c: CambianDePersona | undefined, no: NoSeMueven | undefined): ResumenDelDialogo | null {
  if (!c || c.total === 0) return null
  const quietos = no?.total ?? 0
  return {
    resaltar: c.resaltar,
    titulo: `${c.resaltar ? `${formatoNumero(c.total)} de los ${tags(c.tagsDelArchivo)}` : tags(c.total)} ${cambia(c.total)} de persona`,
    aviso: c.resaltar ? `${c.total > SON_MUCHOS ? 'Son muchos. ' : ''}Si no lo esperabas, vuelve y revisa el Excel.` : null,
    puntos: [
      ...(c.personasSinTag > 0 ? [`${formatoNumero(c.personasSinTag)} ${c.personasSinTag === 1 ? 'persona se queda' : 'personas se quedan'} sin TAG.`] : []),
      'Los meses que tenían pagados no pasan.',
      ...(quietos > 0 ? [`${tags(quietos)} no se ${quietos === 1 ? 'mueve' : 'mueven'}.`] : []),
    ],
    boton: `Importar y mover ${tags(c.total)}`,
  }
}
