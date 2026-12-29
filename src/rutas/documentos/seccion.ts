import { renglonesDeFirma } from '../firmas/textos'
import type { useDocumentos } from './datos'
import type { ListaDeDocumentos } from './textos'

/** Lo que la ficha muestra en «Documentos»: a quien está dado de baja ya no se le pide nada. Nulo si no hay nada que mostrar. */
export function contenidoDeDocumentos(d: ListaDeDocumentos, tipo: string, rol: string | undefined, activo: boolean): ListaDeDocumentos | null {
  const suyo = activo ? d : { ...d, requeridos: [], faltan: [], firmasPendientes: [] }
  const { actuales, anteriores } = renglonesDeFirma(suyo, tipo)
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  // Spec 050 (A4): los adicionales todavía no se muestran en la ficha (frame 23, pendiente); solos no hacen una tarjeta vacía.
  const documentos = suyo.documentos.filter((x) => x.clase !== 'adicional').length
  return documentos + suyo.requeridos.length + actuales.length + (supervisa ? anteriores.length : 0) > 0 ? suyo : null
}

/** ¿La ficha le guarda su columna a «Documentos»? Mientras se leen, sí: si no, las otras tarjetas saltarían (spec 048). */
export const llevaDocumentos = ({ q, vigente, fallo }: Pick<ReturnType<typeof useDocumentos>, 'vigente' | 'fallo'> & { q: { isPending: boolean } }, tipo: string, rol: string | undefined, activo: boolean): boolean =>
  !!fallo || (vigente ? contenidoDeDocumentos(vigente, tipo, rol, activo) !== null : q.isPending)
